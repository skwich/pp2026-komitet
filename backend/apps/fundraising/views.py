from django.db import transaction
from django.db.models import Q

from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.groups.models import (
    ClassGroup,
    Child,
    GroupMembership,
    TreasurerAssignment,
)

from .models import (
    Fundraising,
    FundraisingGroup,
    FundraisingParticipant,
)

from .serializers import (
    FundraisingCreateSerializer,
    FundraisingSummarySerializer,
)


class FundraisingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        """
        Возвращает сборы, которыми управляет текущий пользователь.
        """

        fundraisings = (
            Fundraising.objects
            .filter(
                Q(treasurer_assignment__user=request.user)
                | Q(
                    fundraising_groups__group__treasurer_assignments__user=request.user,
                    fundraising_groups__group__treasurer_assignments__is_active=True,
                )
            )
            .select_related("treasurer_assignment")
            .distinct()
            .order_by("-published_at")
        )

        serializer = FundraisingSummarySerializer(
            fundraisings,
            many=True,
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        """
        Создаёт сбор, добавляет группы и карточки участников.
        """

        serializer = FundraisingCreateSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        group_ids = data["groupIds"]
        participant_ids = data["participantIds"]

        # 1. Получаем действующие назначения казначея
        # для всех выбранных групп.

        assignments = (
            TreasurerAssignment.objects
            .filter(
                user=request.user,
                group_id__in=group_ids,
                is_active=True,
            )
            .select_related("group")
        )

        assignments_by_group = {
            assignment.group_id: assignment
            for assignment in assignments
        }

        # Проверяем, что пользователь имеет права на каждую группу.

        if set(assignments_by_group) != set(group_ids):
            raise PermissionDenied(
                "У вас нет прав казначея для одной или нескольких выбранных групп."
            )

        # 2. Получаем участников выбранных групп.

        memberships = list(
            GroupMembership.objects
            .filter(
                id__in=participant_ids,
                group_id__in=group_ids,
                is_active=True,
            )
            .select_related("child", "group")
            .order_by("id")
        )

        # Проверяем, что все переданные участники существуют,
        # активны и принадлежат выбранным группам.

        if len(memberships) != len(participant_ids):
            raise serializers.ValidationError({
                "participantIds": (
                    "Один или несколько участников не найдены, "
                    "неактивны или не принадлежат выбранным группам."
                )
            })

        # 3. Выбираем назначение, от имени которого создаётся сбор.
        # Используем казначея первой выбранной группы.

        main_assignment = assignments_by_group[group_ids[0]]

        # 4. Определяем основание расчёта.

        calculation_basis = (
            "estimate"
            if data["paymentMode"] == "before-purchases"
            else "actual-expenses"
        )

        # 5. Создаём основной сбор.

        fundraising = Fundraising.objects.create(
            name=data["name"],
            due_date=data["dueDate"],
            fundraiser_type=data["fundraiserType"],
            status="active",
            payment_mode=data["paymentMode"],
            calculation_basis=calculation_basis,
            treasurer_assignment=main_assignment,
            recipient=data.get("recipient", ""),
            payment_url=data.get("paymentUrl", ""),
            payment_phone=data.get("paymentPhone", ""),
            bank=data.get("bank", ""),
        )

        # 6. Создаём связи сбора с выбранными группами.

        fundraising_groups = FundraisingGroup.objects.bulk_create(
            [
                FundraisingGroup(
                    fundraising=fundraising,
                    group_id=group_id,
                )
                for group_id in group_ids
            ]
        )

        fundraising_groups_by_id = {
            item.group_id: item
            for item in fundraising_groups
        }

        # 7. Создаём карточки детей, включённых в сбор.

        participants_to_create = []

        for membership in memberships:
            fundraising_group = fundraising_groups_by_id[
                membership.group_id
            ]

            participants_to_create.append(
                FundraisingParticipant(
                    fundraising_group=fundraising_group,
                    child=membership.child,
                    is_participating=True,
                )
            )

        FundraisingParticipant.objects.bulk_create(
            participants_to_create
        )

        # 8. Возвращаем созданный сбор.

        response_serializer = FundraisingSummarySerializer(
            fundraising
        )

        return Response(
            {
                **response_serializer.data,
                "message": "Сбор успешно создан.",
                "participantsCount": len(participants_to_create),
                "groupsCount": len(group_ids),
            },
            status=status.HTTP_201_CREATED,
        )