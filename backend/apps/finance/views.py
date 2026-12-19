from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.http import FileResponse
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.fundraising.models import Fundraising, FundraisingParticipant
from apps.groups.models import Child, ParentContact
from .calculations import (
    ZERO,
    build_participant_rows,
    create_refund_preview,
    get_accrual_snapshot,
    get_estimate_totals,
    get_finance_overview,
    get_participant_financials,
    money,
    money_string,
)
from apps.notifications.models import Notification
from .models import (
    Contribution,
    EstimateItem,
    FundraisingExpense,
    ParticipantCompanions,
    ParticipantDiscount,
    ParticipantRefund,
    ParticipantSettlement,
    RefundQuote,
)
from .serializers import (
    CompanionWriteSerializer,
    ContributionConfirmationSerializer,
    ContributionWriteSerializer,
    ParentContributionWriteSerializer,
    ExpenseReadSerializer,
    ExpenseWriteSerializer,
    EstimateItemWriteSerializer,
    ParticipantDiscountWriteSerializer,
    RefundRecordSerializer,
)


class FinancePagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = None


def get_accessible_fundraising(request, fundraising_id):
    queryset = Fundraising.objects.annotate(
        total_group_count=Count("fundraising_groups__group_id", distinct=True),
        accessible_group_count=Count(
            "fundraising_groups__group_id",
            filter=Q(
                fundraising_groups__group__treasurer_assignments__user=request.user,
                fundraising_groups__group__treasurer_assignments__is_active=True,
            ),
            distinct=True,
        ),
    ).filter(total_group_count__gt=0, total_group_count=F("accessible_group_count"))
    return get_object_or_404(queryset, pk=fundraising_id)


def ensure_not_closed(fundraising):
    if fundraising.status == "closed":
        raise ValidationError("Закрытый сбор нельзя изменять.")


def get_fundraising_participant(fundraising, participant_id):
    return get_object_or_404(
        FundraisingParticipant.objects.select_related("child", "fundraising_group__group", "fundraising_group__fundraising")
        .filter(fundraising_group__fundraising=fundraising),
        pk=participant_id,
    )


def receipt_api_url(request, fundraising_id, receipt_type, object_id):
    """Возвращает URL защищённого API для просмотра чека."""
    return request.build_absolute_uri(
        f"/api/fundraisings/{fundraising_id}/{receipt_type}/{object_id}/receipt/"
    )


def stream_receipt(file_field):
    """Отдаёт загруженный чек как поток, не раскрывая публичный MEDIA_URL."""
    import mimetypes
    from pathlib import PurePosixPath

    content_type = mimetypes.guess_type(file_field.name)[0] or "application/octet-stream"
    response = FileResponse(
        file_field.open("rb"),
        as_attachment=False,
        filename=PurePosixPath(file_field.name).name,
        content_type=content_type,
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response


def get_parent_fundraising_data(user):
    """Собирает финансовые данные только по детям, связанным с родителем."""
    children = list(
        Child.objects.filter(
            parent_contacts__user=user,
            parent_contacts__is_active=True,
        ).distinct().order_by("full_name", "id")
    )
    children_by_id = {child.id: child for child in children}
    child_ids = list(children_by_id)
    grouped_participants = defaultdict(list)

    if child_ids:
        participants = (
            FundraisingParticipant.objects.filter(
                child_id__in=child_ids,
                fundraising_group__fundraising__status__in=["active", "closed"],
            )
            .select_related("child", "fundraising_group__group", "fundraising_group__fundraising")
            .order_by("fundraising_group__fundraising_id", "child__full_name", "id")
        )
        for participant in participants:
            grouped_participants[participant.fundraising_group.fundraising].append(participant)

    children_rows = {
        child.id: {
            "id": str(child.id),
            "name": child.full_name,
            "accrued": ZERO,
            "paid": ZERO,
            "remaining": ZERO,
            "fundraisings": [],
        }
        for child in children
    }
    collection_rows = []
    participant_objects = []

    for fundraising, all_rows in grouped_participants.items():
        # Один ребёнок учитывается в сборе один раз, даже если состоит в нескольких выбранных группах.
        unique_participants = []
        seen_children = set()
        for participant in all_rows:
            if participant.child_id in seen_children:
                continue
            seen_children.add(participant.child_id)
            unique_participants.append(participant)

        financial_rows = build_participant_rows(fundraising, unique_participants)
        for participant, finance in zip(unique_participants, financial_rows):
            participant_objects.append(participant)
            row = {
                "id": str(participant.id),
                "participant_id": participant.id,
                "child_id": str(participant.child_id),
                "child_name": participant.child.full_name,
                "fundraising_id": fundraising.id,
                "fundraising_name": fundraising.name,
                "status": fundraising.status,
                "is_participating": participant.is_participating,
                "due_date": fundraising.due_date.isoformat(),
                "accrued": finance["accrued"],
                "paid": finance["paid"],
                "remaining": finance["remaining"],
                "payment_details": {
                    "recipient": fundraising.recipient,
                    "payment_url": fundraising.payment_url,
                    "payment_phone": fundraising.payment_phone,
                    "bank": fundraising.bank,
                },
            }
            collection_rows.append(row)
            child_row = children_rows[participant.child_id]
            child_row["accrued"] += Decimal(finance["accrued"])
            child_row["paid"] += Decimal(finance["paid"])
            child_row["remaining"] += Decimal(finance["remaining"])
            child_row["fundraisings"].append({
                "id": str(fundraising.id),
                "name": fundraising.name,
                "status": fundraising.status,
                "due_date": fundraising.due_date.isoformat(),
                "accrued": finance["accrued"],
                "paid": finance["paid"],
                "remaining": finance["remaining"],
            })

    for child_row in children_rows.values():
        child_row["accrued"] = money_string(child_row["accrued"])
        child_row["paid"] = money_string(child_row["paid"])
        child_row["remaining"] = money_string(child_row["remaining"])
        child_row["fundraisings"].sort(key=lambda row: (row["due_date"], row["name"]))

    collection_rows.sort(key=lambda row: (row["due_date"], row["fundraising_name"], row["child_name"]))
    return list(children_rows.values()), collection_rows, participant_objects


class FundraisingEstimateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        return Response(get_estimate_totals(fundraising))


class EstimateItemListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        ensure_not_closed(fundraising)
        serializer = EstimateItemWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = EstimateItem.objects.create(fundraising=fundraising, **serializer.validated_data)
        return Response({"id": item.id}, status=status.HTTP_201_CREATED)


class EstimateItemDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, fundraising_id, item_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        ensure_not_closed(fundraising)
        item = get_object_or_404(EstimateItem, fundraising=fundraising, pk=item_id)
        serializer = EstimateItemWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(item, field, value)
        item.save()
        return Response({"id": item.id})

    def delete(self, request, fundraising_id, item_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        ensure_not_closed(fundraising)
        item = get_object_or_404(EstimateItem, fundraising=fundraising, pk=item_id)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class EstimateDiscountView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        ensure_not_closed(fundraising)
        serializer = ParticipantDiscountWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        participant = get_fundraising_participant(fundraising, data["participant_id"])
        if not participant.is_participating:
            raise ValidationError("Нельзя назначить скидку участнику, который вышел из сбора.")

        snapshot = get_accrual_snapshot(fundraising, include_discounts=False)
        gross_accrued = snapshot["gross_accruals"].get(participant.id, ZERO)
        current_discounts = sum((row.amount for row in ParticipantDiscount.objects.filter(participant=participant)), ZERO)
        if current_discounts + data["amount"] > gross_accrued:
            raise ValidationError({"amount": "Сумма скидок не может превышать начисление участника."})

        discount = ParticipantDiscount.objects.create(
            participant=participant,
            amount=data["amount"],
            reason=data["reason"],
            created_by=request.user,
        )
        return Response({"id": discount.id}, status=status.HTTP_201_CREATED)


class FundraisingExpensesView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        queryset = FundraisingExpense.objects.filter(fundraising=fundraising).order_by("-date", "-id")
        paginator = FinancePagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = ExpenseReadSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)

    @transaction.atomic
    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        ensure_not_closed(fundraising)
        serializer = ExpenseWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        # Поле source приходит из формы как подпись для интерфейса;
        # в базе хранится нормализованный payment_source.
        data.pop("source", None)
        if data["payment_source"] == "fundraising":
            cash_balance = get_finance_overview(fundraising)["cash_balance"]
            if data["amount"] > cash_balance:
                raise ValidationError({
                    "amount": (
                        "Недостаточно средств в фонде. Остаток составляет "
                        f"{money_string(cash_balance)} ₽. Укажите оплату личными средствами казначея "
                        "или уменьшите сумму расхода."
                    )
                })
        expense = FundraisingExpense.objects.create(
            fundraising=fundraising,
            created_by=request.user,
            **data,
        )
        return Response(
            ExpenseReadSerializer(expense, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class ParticipantCardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        participant = get_fundraising_participant(fundraising, participant_id)
        companions, _ = ParticipantCompanions.objects.get_or_create(participant=participant)
        financials = get_participant_financials(participant, fundraising)
        has_settlement = ParticipantSettlement.objects.filter(participant=participant).exists()
        parents = participant.child.parent_contacts.filter(is_active=True).select_related("user").order_by("id")
        return Response({
            "id": str(participant.id),
            "child_name": participant.child.full_name,
            "group_name": participant.fundraising_group.group.name,
            "accrued": money_string(financials["accrued"]),
            "paid": money_string(financials["paid"]),
            "remaining": money_string(financials["remaining"]),
            "parents": [
                {
                    "id": str(parent.id),
                    "full_name": parent.full_name,
                    "phone": parent.phone,
                    "has_account": parent.user_id is not None,
                }
                for parent in parents
            ],
            "companions": {"adults": companions.adults, "children": companions.children},
            "permissions": {
                "edit_companions": participant.is_participating and fundraising.status != "closed",
                "record_contribution": participant.is_participating and fundraising.status == "active",
                "record_refund": participant.is_participating and fundraising.status == "active" and get_finance_overview(fundraising)["cash_balance"] > ZERO,
            },
            "is_participating": participant.is_participating,
            "settled": has_settlement,
        })


class ParticipantTransactionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        participant = get_fundraising_participant(fundraising, participant_id)
        rows = []
        contributions = Contribution.objects.filter(participant=participant).order_by("-date", "-id")
        for item in contributions:
            rows.append({
                "id": f"contribution-{item.id}",
                "date": item.date.isoformat(),
                "operation": "Взнос",
                "confirmation": item.confirmation,
                "amount": money_string(item.amount),
                "payment_method": item.payment_method,
                "receipt_url": receipt_api_url(request, item.fundraising_id, "contributions", item.id) if item.receipt else None,
                "sort_key": (item.date.isoformat(), item.id),
            })
        refunds = ParticipantRefund.objects.filter(participant=participant).order_by("-date", "-id")
        for item in refunds:
            rows.append({
                "id": f"refund-{item.id}",
                "date": item.date.isoformat(),
                "operation": "Возврат средств",
                "confirmation": "confirmed",
                "amount": money_string(item.amount),
                "payment_method": None,
                "receipt_url": None,
                "sort_key": (item.date.isoformat(), item.id),
            })
        rows.sort(key=lambda row: row["sort_key"], reverse=True)
        for row in rows:
            row.pop("sort_key", None)
        paginator = FinancePagination()
        page = paginator.paginate_queryset(rows, request, view=self)
        return paginator.get_paginated_response(page)


class ParticipantCompanionsView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        ensure_not_closed(fundraising)
        participant = get_fundraising_participant(fundraising, participant_id)
        if not participant.is_participating:
            raise ValidationError("Нельзя менять сопровождающих после выхода участника из сбора.")
        serializer = CompanionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        companions, _ = ParticipantCompanions.objects.get_or_create(participant=participant)
        companions.adults = serializer.validated_data["adults"]
        companions.children = serializer.validated_data["children"]
        companions.save(update_fields=["adults", "children", "updated_at"])
        return Response({"adults": companions.adults, "children": companions.children})


class ParticipantContributionView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    @transaction.atomic
    def post(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        participant = get_fundraising_participant(fundraising, participant_id)
        if fundraising.status != "active":
            raise ValidationError("Взносы можно фиксировать только после публикации сбора.")
        if not participant.is_participating:
            raise ValidationError("Участник уже вышел из сбора.")
        serializer = ContributionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        participant_finances = get_participant_financials(participant, fundraising)
        pending_amount = Contribution.objects.filter(
            participant=participant,
            confirmation="pending",
        ).aggregate(total=Sum("amount"))["total"] or ZERO
        available_to_pay = max(ZERO, money(participant_finances["remaining"] - pending_amount))
        if data["amount"] > available_to_pay:
            raise ValidationError({
                "amount": (
                    "Сумма превышает задолженность с учётом уже отправленных чеков. "
                    f"Доступно к оплате: {money_string(available_to_pay)} ₽."
                )
            })

        contribution = Contribution.objects.create(
            fundraising=fundraising,
            participant=participant,
            created_by=request.user,
            confirmation="confirmed",
            **data,
        )
        return Response({"id": contribution.id, "confirmation": contribution.confirmation}, status=status.HTTP_201_CREATED)


class ParticipantRefundPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        participant = get_fundraising_participant(fundraising, participant_id)
        if fundraising.status != "active":
            raise ValidationError("Возврат можно рассчитать только для опубликованного сбора.")
        try:
            result = create_refund_preview(participant)
        except ValueError as error:
            raise ValidationError(str(error))
        return Response(result)


class ParticipantRefundView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, fundraising_id, participant_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        ensure_not_closed(fundraising)
        participant = get_fundraising_participant(fundraising, participant_id)
        serializer = RefundRecordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quote = get_object_or_404(
            RefundQuote.objects.select_for_update().filter(participant=participant),
            pk=serializer.validated_data["quote_id"],
        )
        if quote.used_at or ParticipantSettlement.objects.filter(participant=participant).exists():
            raise ValidationError("Этот расчёт уже был использован.")
        if timezone.now() - quote.created_at > timedelta(minutes=15):
            raise ValidationError("Срок действия расчёта истёк. Рассчитайте возврат повторно.")
        if not participant.is_participating:
            raise ValidationError("Участник уже вышел из сбора.")

        overview = get_finance_overview(fundraising)
        if (
            money(overview["cash_balance"]) != money(quote.fund_balance)
            or overview["active_participant_count"] != quote.participant_count
        ):
            raise ValidationError("Финансовые данные изменились. Рассчитайте возврат повторно.")
        if quote.amount <= ZERO:
            raise ValidationError("Сумма возврата равна нулю.")

        participant_finances = get_participant_financials(participant, fundraising)
        final_accrued = max(ZERO, money(participant_finances["accrued"] - quote.amount))
        ParticipantRefund.objects.create(
            participant=participant,
            fundraising=fundraising,
            quote=quote,
            amount=quote.amount,
            created_by=request.user,
        )
        ParticipantSettlement.objects.create(
            participant=participant,
            accrued_at_exit=final_accrued,
            refund_amount=quote.amount,
        )
        participant.is_participating = False
        participant.save(update_fields=["is_participating"])
        quote.used_at = timezone.now()
        quote.save(update_fields=["used_at"])
        return Response({"amount": money_string(quote.amount), "status": "refunded"}, status=status.HTTP_201_CREATED)


class ParentChildrenOverviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        children, collections, _ = get_parent_fundraising_data(request.user)
        total_remaining = money(sum((Decimal(item["remaining"]) for item in collections), ZERO))
        return Response({
            "total_remaining": money_string(total_remaining),
            "children": children,
        })


class ParentFamilyAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        children, collections, participants = get_parent_fundraising_data(request.user)
        total_accrued = money(sum((Decimal(item["accrued"]) for item in collections), ZERO))
        total_paid = money(sum((Decimal(item["paid"]) for item in collections), ZERO))
        total_remaining = money(sum((Decimal(item["remaining"]) for item in collections), ZERO))

        expenses = [
            {
                "id": f"participant-{item['participant_id']}",
                "name": f"{item['fundraising_name']} — {item['child_name']}",
                "amount": item["accrued"],
                "payment_details": item["payment_details"],
            }
            for item in collections
        ]

        payments = []
        if participants:
            contributions = (
                Contribution.objects.filter(participant__in=participants)
                .select_related("participant__child", "fundraising")
                .order_by("-date", "-id")
            )
            confirmation_labels = {
                "pending": "Ожидает подтверждения",
                "confirmed": "Подтверждён",
                "rejected": "Отклонён",
            }
            for item in contributions:
                payments.append({
                    "id": f"contribution-{item.id}",
                    "date": item.date.isoformat(),
                    "amount": money_string(item.amount),
                    "confirmation": confirmation_labels[item.confirmation],
                    "status": f"{item.participant.child.full_name} — {item.fundraising.name}",
                    "operation": "Взнос",
                    "receipt_url": receipt_api_url(request, item.fundraising_id, "contributions", item.id) if item.receipt else None,
                })

            refunds = (
                ParticipantRefund.objects.filter(participant__in=participants)
                .select_related("participant__child", "fundraising")
                .order_by("-date", "-id")
            )
            for item in refunds:
                payments.append({
                    "id": f"refund-{item.id}",
                    "date": item.date.isoformat(),
                    "amount": money_string(-item.amount),
                    "confirmation": "Подтверждён",
                    "status": f"{item.participant.child.full_name} — {item.fundraising.name}",
                    "operation": "Возврат средств",
                    "receipt_url": None,
                })

        payments.sort(key=lambda row: (row["date"], row["id"]), reverse=True)
        return Response({
            "totalAccrued": money_string(total_accrued),
            "paid": money_string(total_paid),
            "remaining": money_string(total_remaining),
            "expenses": expenses,
            "payments": payments,
            "targets": [
                item for item in collections
                if item["status"] == "active"
                and item["is_participating"]
                and Decimal(item["remaining"]) > ZERO
            ],
            "children": children,
        })


class ParentContributionSubmitView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    @transaction.atomic
    def post(self, request, fundraising_id):
        fundraising = get_object_or_404(Fundraising.objects.filter(status="active"), pk=fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        serializer = ParentContributionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        participant = get_object_or_404(
            FundraisingParticipant.objects.select_related("fundraising_group__fundraising")
            .filter(
                pk=data["participant_id"],
                fundraising_group__fundraising=fundraising,
                is_participating=True,
                child__parent_contacts__user=request.user,
                child__parent_contacts__is_active=True,
            ).distinct()
        )
        participant_finances = get_participant_financials(participant, fundraising)
        pending_amount = Contribution.objects.filter(
            participant=participant,
            confirmation="pending",
        ).aggregate(total=Sum("amount"))["total"] or ZERO
        available_to_pay = max(ZERO, money(participant_finances["remaining"] - pending_amount))
        if data["amount"] > available_to_pay:
            raise ValidationError({
                "amount": (
                    "Сумма превышает задолженность с учётом уже отправленных чеков. "
                    f"Доступно к оплате: {money_string(available_to_pay)} ₽."
                )
            })

        contribution = Contribution.objects.create(
            fundraising=fundraising,
            participant=participant,
            date=data["date"],
            amount=data["amount"],
            payment_method=data["payment_method"],
            confirmation="pending",
            receipt=data["receipt"],
            created_by=request.user,
        )
        return Response({
            "id": contribution.id,
            "confirmation": contribution.confirmation,
            "message": "Чек отправлен казначею на подтверждение.",
        }, status=status.HTTP_201_CREATED)


class ContributionConfirmationView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request, fundraising_id, contribution_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        if fundraising.status != "active":
            raise ValidationError("Подтверждать взносы можно только в активном сборе.")
        contribution = get_object_or_404(
            Contribution.objects.select_for_update(),
            fundraising=fundraising,
            pk=contribution_id,
        )
        if contribution.confirmation != "pending":
            raise ValidationError("Этот взнос уже обработан.")
        serializer = ContributionConfirmationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_confirmation = serializer.validated_data["confirmation"]
        if next_confirmation == "confirmed":
            participant_finances = get_participant_financials(
                contribution.participant, fundraising
            )
            if contribution.amount > participant_finances["remaining"]:
                raise ValidationError({
                    "confirmation": (
                        "Нельзя подтвердить этот чек: его сумма превышает текущую задолженность "
                        f"({money_string(participant_finances['remaining'])} ₽). "
                        "Возможно, другой взнос уже был учтён. Отклоните дублирующий чек."
                    )
                })

        contribution.confirmation = next_confirmation
        contribution.save(update_fields=["confirmation"])

        decision_text = "подтверждён" if contribution.confirmation == "confirmed" else "отклонён"
        notified_users = set()
        contacts = contribution.participant.child.parent_contacts.filter(
            is_active=True,
            user__isnull=False,
            user__is_active=True,
        ).select_related("user")
        for contact in contacts:
            if contact.user_id in notified_users:
                continue
            notified_users.add(contact.user_id)
            Notification.objects.create(
                user=contact.user,
                kind="contribution_status",
                title=f"Взнос по сбору «{fundraising.name}» {decision_text}",
                message=(
                    f"Казначей {decision_text} подтверждение оплаты "
                    f"{money_string(contribution.amount)} ₽ за ребёнка "
                    f"{contribution.participant.child.full_name}."
                    if contribution.confirmation == "confirmed"
                    else f"Казначей отклонил чек на {money_string(contribution.amount)} ₽ "
                         f"за ребёнка {contribution.participant.child.full_name}. "
                         "Проверьте чек и при необходимости отправьте его повторно."
                ),
                related_fundraising_id=fundraising.id,
            )

        return Response({"id": contribution.id, "confirmation": contribution.confirmation})


class ContributionReceiptView(APIView):
    """Чек взноса доступен только казначею сбора или родителю ребёнка."""
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, contribution_id):
        fundraising = get_object_or_404(Fundraising, pk=fundraising_id)
        contribution = get_object_or_404(
            Contribution.objects.select_related("participant__child"),
            fundraising=fundraising,
            pk=contribution_id,
        )
        if not contribution.receipt:
            from django.http import Http404
            raise Http404("Чек не прикреплён.")

        is_treasurer = Fundraising.objects.filter(pk=fundraising_id).annotate(
            total_group_count=Count("fundraising_groups__group_id", distinct=True),
            accessible_group_count=Count(
                "fundraising_groups__group_id",
                filter=Q(
                    fundraising_groups__group__treasurer_assignments__user=request.user,
                    fundraising_groups__group__treasurer_assignments__is_active=True,
                ),
                distinct=True,
            ),
        ).filter(total_group_count__gt=0, total_group_count=F("accessible_group_count")).exists()
        is_parent = ParentContact.objects.filter(
            child=contribution.participant.child,
            user=request.user,
            is_active=True,
        ).exists()
        if not (is_treasurer or is_parent):
            raise PermissionDenied("У вас нет доступа к этому чеку.")
        return stream_receipt(contribution.receipt)


class FundraisingExpenseReceiptView(APIView):
    """Чек расхода доступен только казначею соответствующего сбора."""
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, expense_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        expense = get_object_or_404(
            FundraisingExpense,
            fundraising=fundraising,
            pk=expense_id,
        )
        if not expense.receipt:
            from django.http import Http404
            raise Http404("Чек не прикреплён.")
        return stream_receipt(expense.receipt)


class FundraisingReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request, fundraising_id)
        overview = get_finance_overview(fundraising)
        expenses = list(FundraisingExpense.objects.filter(fundraising=fundraising).order_by("date", "id"))
        expense_rows = [
            {
                "id": item.id,
                "date": item.date.isoformat(),
                "category": item.category,
                "amount": money_string(item.amount),
                "refund_amount": money_string(item.refund_amount),
                "net_amount": money_string(item.net_amount),
                "payment_source": item.payment_source,
                "source_label": item.get_payment_source_display(),
                "receipt_url": receipt_api_url(request, item.fundraising_id, "expenses", item.id) if item.receipt else None,
            }
            for item in expenses
        ]
        participant_rows = build_participant_rows(fundraising)
        return Response({
            "id": str(fundraising.id),
            "title": fundraising.name,
            "status": fundraising.status,
            "due_date": fundraising.due_date.isoformat(),
            "calculation_basis": fundraising.calculation_basis,
            "payment_mode": fundraising.payment_mode,
            "totals": {
                "accrued": money_string(overview["accrued"]),
                "paid": money_string(overview["paid"]),
                "remaining": money_string(overview["remaining"]),
                "spent": money_string(overview["spent"]),
                "cash_balance": money_string(overview["cash_balance"]),
                "treasurer_personal_expenses": money_string(overview["treasurer_personal_expenses"]),
            },
            "participants": participant_rows,
            "expenses": expense_rows,
        })
