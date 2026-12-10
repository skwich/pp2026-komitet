from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.groups.models import GroupMembership, TreasurerAssignment

from .models import (
    Fundraising,
    FundraisingGroup,
    FundraisingParticipant,
)
from .serializers import (
    FundraisingCardSerializer,
    FundraisingCreateSerializer,
    FundraisingParticipantSerializer,
    FundraisingSummarySerializer,
)


class FundraisingPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = None


def accessible_fundraisings(user):
    """Сборы, связанные с группами, где пользователь — действующий казначей."""

    return (
        Fundraising.objects.filter(
            fundraising_groups__group__treasurer_assignments__user=user,
            fundraising_groups__group__treasurer_assignments__is_active=True,
        )
        .select_related("treasurer_assignment")
        .distinct()
    )


def get_accessible_fundraising(user, fundraising_id):
    return get_object_or_404(
        accessible_fundraisings(user),
        pk=fundraising_id,
    )


class FundraisingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        """Возвращает сборы, которыми управляет текущий казначей."""

        fundraisings = accessible_fundraisings(request.user).order_by(
            "-published_at", "-id"
        )
        serializer = FundraisingSummarySerializer(fundraisings, many=True)
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        """Создаёт черновик сбора, группы и карточки выбранных участников."""

        serializer = FundraisingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        group_ids = data["groupIds"]
        participant_ids = data["participantIds"]

        assignments = (
            TreasurerAssignment.objects.filter(
                user=request.user,
                group_id__in=group_ids,
                is_active=True,
            )
            .select_related("group")
        )
        assignments_by_group = {
            assignment.group_id: assignment for assignment in assignments
        }

        if set(assignments_by_group) != set(group_ids):
            raise PermissionDenied(
                "У вас нет прав казначея для одной или нескольких выбранных групп."
            )

        memberships = list(
            GroupMembership.objects.filter(
                id__in=participant_ids,
                group_id__in=group_ids,
                is_active=True,
            )
            .select_related("child", "group")
            .order_by("id")
        )

        if len(memberships) != len(participant_ids):
            raise ValidationError({
                "participantIds": (
                    "Один или несколько участников не найдены, неактивны "
                    "или не принадлежат выбранным группам."
                )
            })

        main_assignment = assignments_by_group[group_ids[0]]
        calculation_basis = (
            "estimate"
            if data["paymentMode"] == "before-purchases"
            else "actual-expenses"
        )

        fundraising = Fundraising.objects.create(
            name=data["name"],
            due_date=data["dueDate"],
            fundraiser_type=data["fundraiserType"],
            status="draft",
            payment_mode=data["paymentMode"],
            calculation_basis=calculation_basis,
            treasurer_assignment=main_assignment,
            recipient=data.get("recipient", ""),
            payment_url=data.get("paymentUrl", ""),
            payment_phone=data.get("paymentPhone", ""),
            bank=data.get("bank", ""),
        )

        fundraising_groups = FundraisingGroup.objects.bulk_create(
            [
                FundraisingGroup(fundraising=fundraising, group_id=group_id)
                for group_id in group_ids
            ]
        )
        fundraising_groups_by_id = {
            item.group_id: item for item in fundraising_groups
        }

        participants_to_create = [
            FundraisingParticipant(
                fundraising_group=fundraising_groups_by_id[membership.group_id],
                child=membership.child,
                is_participating=True,
            )
            for membership in memberships
        ]
        FundraisingParticipant.objects.bulk_create(participants_to_create)

        response_serializer = FundraisingSummarySerializer(fundraising)
        return Response(
            {
                **response_serializer.data,
                "message": "Черновик сбора успешно создан.",
                "participantsCount": len(participants_to_create),
                "groupsCount": len(group_ids),
            },
            status=status.HTTP_201_CREATED,
        )


class FundraisingDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        serializer = FundraisingCardSerializer(fundraising)
        return Response(serializer.data)


class FundraisingParticipantsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)
        participants = (
            FundraisingParticipant.objects.filter(
                fundraising_group__fundraising=fundraising,
                is_participating=True,
            )
            .select_related("child")
            .order_by("child__full_name", "id")
        )

        paginator = FundraisingPagination()
        page = paginator.paginate_queryset(participants, request, view=self)
        serializer = FundraisingParticipantSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class FundraisingRowsView(APIView):
    """Пока возвращает пустые страницы: учёт взносов и платежей ещё не реализован."""

    permission_classes = [IsAuthenticated]

    def get(self, request, fundraising_id, tab):
        get_accessible_fundraising(request.user, fundraising_id)
        if tab not in {"contributions", "payments"}:
            return Response(
                {"detail": "Неизвестный тип финансовой операции."},
                status=status.HTTP_404_NOT_FOUND,
            )

        paginator = FundraisingPagination()
        page = paginator.paginate_queryset([], request, view=self)
        return paginator.get_paginated_response(page)


class FundraisingPublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id):
        fundraising = get_accessible_fundraising(request.user, fundraising_id)

        if fundraising.status == "closed":
            return Response(
                {"detail": "Закрытый сбор нельзя опубликовать."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if fundraising.status == "draft":
            fundraising.status = "active"
            fundraising.published_at = timezone.now()
            fundraising.save(update_fields=["status", "published_at"])

        return Response({"status": fundraising.status})


class FundraisingRemindView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, fundraising_id):
        get_accessible_fundraising(request.user, fundraising_id)
        return Response(
            {"detail": "Отправка напоминаний пока не подключена."},
            status=status.HTTP_501_NOT_IMPLEMENTED,
        )
