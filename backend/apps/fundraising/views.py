from decimal import Decimal

from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.finance.calculations import (
    build_participant_rows,
    get_finance_overview,
    money_string,
)
from apps.finance.models import Contribution, FundraisingExpense
from apps.finance.serializers import ContributionReadSerializer
from apps.groups.models import GroupMembership, TreasurerAssignment, ParentContact
from apps.notifications.models import Notification

from .models import Fundraising, FundraisingGroup, FundraisingParticipant
from .serializers import (
    FundraisingCardSerializer,
    FundraisingCreateSerializer,
    FundraisingParticipantSerializer,
    FundraisingSummarySerializer,
    FundraisingAddParticipantsSerializer,
)


class FundraisingPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = None


def accessible_fundraisings(user):
    return (
        Fundraising.objects.annotate(
            total_group_count=Count("fundraising_groups__group_id", distinct=True),
            accessible_group_count=Count(
                "fundraising_groups__group_id",
                filter=Q(
                    fundraising_groups__group__treasurer_assignments__user=user,
                    fundraising_groups__group__treasurer_assignments__is_active=True,
                ),
                distinct=True,
            ),
        )
        .filter(total_group_count__gt=0, total_group_count=F("accessible_group_count"))
        .select_related("treasurer_assignment")
        .distinct()
    )


def get_accessible_fundraising(user, fundraising_id):
    return get_object_or_404(accessible_fundraisings(user), pk=fundraising_id)


class FundraisingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fundraisings = accessible_fundraisings(request.user).order_by("-published_at", "-id")
        serializer = FundraisingSummarySerializer(fundraisings, many=True)
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        serializer = FundraisingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        group_ids = data["groupIds"]
        participant_ids = data["participantIds"]

        assignments = TreasurerAssignment.objects.filter(
            user=request.user,
            group_id__in=group_ids,
            is_active=True,
        ).select_related("group")
        assignments_by_group = {assignment.group_id: assignment for assignment in assignments}
        if set(assignments_by_group) != set(group_ids):
            raise PermissionDenied("У вас нет прав казначея для одной или нескольких выбранных групп.")

        memberships = list(
            GroupMembership.objects.filter(
                id__in=participant_ids,
                group_id__in=group_ids,
                is_active=True,
            ).select_related("child", "group").order_by("id")
        )
        if len(memberships) != len(participant_ids):
            raise ValidationError({
                "participantIds": "Один или несколько участников не найдены, неактивны или не принадлежат выбранным группам."
            })

        # Если один и тот же ребёнок состоит в нескольких выбранных группах,
        # в рамках одного сбора он должен учитываться только один раз.
        unique_memberships = []
        seen_child_ids = set()
        for membership in memberships:
            if membership.child_id in seen_child_ids:
                continue
            seen_child_ids.add(membership.child_id)
            unique_memberships.append(membership)
        memberships = unique_memberships

        main_assignment = assignments_by_group[group_ids[0]]
        calculation_basis = "estimate" if data["paymentMode"] == "before-purchases" else "actual-expenses"
        publish_immediately = data.get("publishImmediately", False)
        fundraising = Fundraising.objects.create(
            name=data["name"],
            due_date=data["dueDate"],
            fundraiser_type=data["fundraiserType"],
            status="active" if publish_immediately else "draft",
            payment_mode=data["paymentMode"],
            calculation_basis=calculation_basis,
            treasurer_assignment=main_assignment,
            recipient=data.get("recipient", ""),
            payment_url=data.get("paymentUrl", ""),
            payment_phone=data.get("paymentPhone", ""),
            bank=data.get("bank", ""),
            published_at=timezone.now() if publish_immediately else None,
        )

        FundraisingGroup.objects.bulk_create([
            FundraisingGroup(fundraising=fundraising, group_id=group_id)
            for group_id in group_ids
        ])
        by_group_id = {
            item.group_id: item
            for item in FundraisingGroup.objects.filter(fundraising=fundraising)
        }
        FundraisingParticipant.objects.bulk_create([
            FundraisingParticipant(
                fundraising_group=by_group_id[membership.group_id],
                child=membership.child,
                is_participating=True,
            )
            for membership in memberships
        ])

        response_data = FundraisingSummarySerializer(fundraising).data
        return Response({
            **response_data,
            "message": (
                "Сбор успешно создан и опубликован."
                if publish_immediately
                else "Черновик сбора успешно создан."
            ),
            "participantsCount": len(memberships),
            "groupsCount": len(group_ids),
        }, status=status.HTTP_201_CREATED)


class FundraisingDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        return Response(FundraisingCardSerializer(fundraising).data)


class FundraisingParticipantsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        participants = (
            FundraisingParticipant.objects.filter(
                fundraising_group__fundraising=fundraising,
                is_participating=True,
            )
            .select_related("child", "fundraising_group__group")
            .order_by("child__full_name", "id")
        )
        search = request.query_params.get("search", "").strip()
        if search:
            participants = participants.filter(child__full_name__icontains=search)
        paginator = FundraisingPagination()
        page = paginator.paginate_queryset(participants, request, view=self)
        financial_rows = {
            int(row["id"]): {
                "accrued": row["accrued"],
                "paid": row["paid"],
                "remaining": row["remaining"],
            }
            for row in build_participant_rows(fundraising, list(page))
        }
        serializer = FundraisingParticipantSerializer(page, many=True, context={"financials": financial_rows})
        return paginator.get_paginated_response(serializer.data)

    @transaction.atomic
    def post(self, request, fundraising_id):
        """Добавляет выбранных детей из доступных казначею групп в сбор."""
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        fundraising = Fundraising.objects.select_for_update().get(pk=fundraising.pk)
        if fundraising.status == "closed":
            raise ValidationError("Нельзя добавлять участников в закрытый сбор.")

        serializer = FundraisingAddParticipantsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        group_ids = serializer.validated_data["groupIds"]
        participant_ids = serializer.validated_data["participantIds"]

        assignments = TreasurerAssignment.objects.filter(
            user=request.user,
            group_id__in=group_ids,
            is_active=True,
        ).values_list("group_id", flat=True)
        if set(assignments) != set(group_ids):
            raise PermissionDenied(
                "Добавлять участников можно только из групп, где вы назначены казначеем."
            )

        memberships = list(
            GroupMembership.objects.filter(
                id__in=participant_ids,
                group_id__in=group_ids,
                is_active=True,
            ).select_related("child", "group").order_by("id")
        )
        if len(memberships) != len(participant_ids):
            raise ValidationError({
                "participantIds": (
                    "Один или несколько выбранных участников не найдены, неактивны "
                    "или не принадлежат выбранным группам."
                )
            })

        existing_child_ids = set(
            FundraisingParticipant.objects.filter(
                fundraising_group__fundraising=fundraising,
            ).values_list("child_id", flat=True)
        )
        seen_child_ids = set(existing_child_ids)
        new_memberships = []
        skipped = 0
        for membership in memberships:
            if membership.child_id in seen_child_ids:
                skipped += 1
                continue
            seen_child_ids.add(membership.child_id)
            new_memberships.append(membership)

        if not new_memberships:
            return Response({
                "added": 0,
                "skipped": skipped,
                "message": "Все выбранные дети уже включены в этот сбор.",
            })

        new_group_ids = sorted({membership.group_id for membership in new_memberships})
        group_links = {
            item.group_id: item
            for item in FundraisingGroup.objects.filter(
                fundraising=fundraising,
                group_id__in=new_group_ids,
            )
        }
        missing_group_ids = [group_id for group_id in new_group_ids if group_id not in group_links]
        if missing_group_ids:
            FundraisingGroup.objects.bulk_create([
                FundraisingGroup(fundraising=fundraising, group_id=group_id)
                for group_id in missing_group_ids
            ])
            group_links.update({
                item.group_id: item
                for item in FundraisingGroup.objects.filter(
                    fundraising=fundraising,
                    group_id__in=missing_group_ids,
                )
            })

        FundraisingParticipant.objects.bulk_create([
            FundraisingParticipant(
                fundraising_group=group_links[membership.group_id],
                child=membership.child,
                is_participating=True,
            )
            for membership in new_memberships
        ])

        return Response({
            "added": len(new_memberships),
            "skipped": skipped,
            "message": (
                f"Добавлено участников: {len(new_memberships)}."
                + (f" Уже состояли в сборе: {skipped}." if skipped else "")
            ),
        }, status=status.HTTP_201_CREATED)


class FundraisingRowsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, tab):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        paginator = FundraisingPagination()
        if tab == "contributions":
            queryset = Contribution.objects.filter(fundraising=fundraising).select_related("participant__child").order_by("-date", "-id")
            page = paginator.paginate_queryset(queryset, request, view=self)
            rows = [
                {
                    "id": item.id,
                    "child_name": item.participant.child.full_name,
                    "date": item.date.isoformat(),
                    "confirmation": item.confirmation,
                    "amount": money_string(item.amount),
                    "receipt_url": request.build_absolute_uri(f"/api/fundraisings/{item.fundraising_id}/contributions/{item.id}/receipt/") if item.receipt else None,
                }
                for item in page
            ]
        elif tab == "payments":
            queryset = FundraisingExpense.objects.filter(fundraising=fundraising).order_by("-date", "-id")
            page = paginator.paginate_queryset(queryset, request, view=self)
            rows = [
                {
                    "id": item.id,
                    "child_name": item.category,
                    "date": item.date.isoformat(),
                    "confirmation": "confirmed",
                    "amount": money_string(item.net_amount),
                    "payment_source": item.payment_source,
                    "receipt_url": request.build_absolute_uri(f"/api/fundraisings/{item.fundraising_id}/expenses/{item.id}/receipt/") if item.receipt else None,
                }
                for item in page
            ]
        else:
            raise ValidationError("Неизвестный тип финансовой операции.")
        return paginator.get_paginated_response(rows)


class FundraisingPublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        if fundraising.status == "closed":
            raise ValidationError("Закрытый сбор нельзя опубликовать.")
        if fundraising.status == "draft":
            fundraising.status = "active"
            fundraising.published_at = timezone.now()
            fundraising.save(update_fields=["status", "published_at"])
        return Response({"status": fundraising.status})


class FundraisingRemindView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        if fundraising.status != "active":
            raise ValidationError("Напоминания можно отправить только по опубликованному сбору.")

        rows = build_participant_rows(fundraising, list(
            FundraisingParticipant.objects.filter(
                fundraising_group__fundraising=fundraising,
                is_participating=True,
            ).select_related("child").order_by("id")
        ))
        owing_ids = [int(row["id"]) for row in rows if Decimal(row["remaining"]) > 0]
        if not owing_ids:
            return Response({"sent": 0, "message": "Задолженности отсутствуют."})

        contacts = ParentContact.objects.filter(
            child__fundraising_participations__id__in=owing_ids,
            is_active=True,
            user__isnull=False,
            user__is_active=True,
        ).select_related("user").distinct()
        messages = {}
        for contact in contacts:
            messages[contact.user_id] = contact.user
        created = 0
        for user in messages.values():
            Notification.objects.create(
                user=user,
                kind="fundraising_reminder",
                title=f"Напоминание о сборе «{fundraising.name}»",
                message=f"По сбору «{fundraising.name}» срок оплаты — {fundraising.due_date:%d.%m.%Y}. Проверьте сумму задолженности в личном кабинете.",
                related_fundraising_id=fundraising.id,
            )
            created += 1
        return Response({
            "sent": created,
            "message": "Созданы уведомления в личных кабинетах родителей. SMS и электронная почта не отправлялись.",
        })
