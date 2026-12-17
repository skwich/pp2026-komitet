from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User

from .models import (
    ClassGroup,
    Child,
    GroupMembership,
    ParentContact,
    TreasurerAssignment,
)

from .permissions import GroupTreasurerMixin

from .serializers import (
    GroupSummarySerializer,
    GroupDetailSerializer,
    GroupRenameSerializer,
    ParticipantSerializer,
    ParticipantWriteSerializer,
)


def save_parent_contacts(child, parents):
    """
    Сохраняет актуальные контакты родителей.

    Если номер не изменился, существующая запись обновляется.
    Если номер изменился, старый контакт деактивируется.
    """

    existing_contacts = {
        contact.phone: contact
        for contact in child.parent_contacts.all()
    }

    actual_phones = set()

    for parent_data in parents:
        phone = parent_data["phone"]
        full_name = parent_data["full_name"]

        actual_phones.add(phone)

        contact = existing_contacts.get(phone)

        if contact:
            contact.full_name = full_name
            contact.is_active = True
            if contact.user_id is None:
                contact.user = User.objects.filter(phone=phone).first()

            contact.save(
                update_fields=["full_name", "is_active", "user"]
            )
        else:
            ParentContact.objects.create(
                child=child,
                full_name=full_name,
                phone=phone,
                user=User.objects.filter(phone=phone).first(),
            )

    # Контакты, которых больше нет в форме, перестают быть актуальными.
    child.parent_contacts.exclude(
        phone__in=actual_phones
    ).update(is_active=False)


class GroupListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        groups = (
            ClassGroup.objects
            .filter(
                treasurer_assignments__user=request.user,
                treasurer_assignments__is_active=True,
            )
            .annotate(
                active_participants_count=Count(
                    "memberships",
                    filter=Q(memberships__is_active=True),
                    distinct=True,
                )
            )
            .distinct()
            .order_by("id")
        )

        serializer = GroupSummarySerializer(
            groups,
            many=True,
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        # Создаём группу.
        group = ClassGroup.objects.create(
            name="",
            created_by=request.user,
        )

        # Автоматически назначаем создателя казначеем.
        TreasurerAssignment.objects.create(
            group=group,
            user=request.user,
            assigned_by=request.user,
        )

        group.active_participants_count = 0

        serializer = GroupSummarySerializer(group)

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
        )


class GroupDetailView(GroupTreasurerMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group = self.get_group()

        serializer = GroupDetailSerializer(group)

        return Response(serializer.data)

    def patch(self, request, group_id):
        group = self.get_group()

        serializer = GroupRenameSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        group.name = serializer.validated_data["name"]
        group.save(update_fields=["name"])

        return Response(
            GroupDetailSerializer(group).data
        )


class GroupParticipantsView(GroupTreasurerMixin, APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, group_id):
        group = self.get_group()

        serializer = ParticipantWriteSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        # Создаём ребёнка.
        child = Child.objects.create(
            full_name=data["full_name"]
        )

        # Добавляем его в группу.
        membership = GroupMembership.objects.create(
            group=group,
            child=child,
        )

        # Сохраняем контакты родителей.
        save_parent_contacts(
            child,
            data.get("parents", []),
        )

        return Response(
            ParticipantSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class GroupParticipantDetailView(GroupTreasurerMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_participant(self, group, participant_id):
        return get_object_or_404(
            GroupMembership.objects.select_related("child").filter(
                group=group,
                is_active=True,
            ),
            pk=participant_id,
        )

    @transaction.atomic
    def patch(self, request, group_id, participant_id):
        group = self.get_group()

        membership = self.get_participant(
            group,
            participant_id,
        )

        serializer = ParticipantWriteSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        # Обновляем ФИО ребёнка.
        child = membership.child

        child.full_name = data["full_name"]

        child.save(update_fields=["full_name"])

        # Обновляем контакты родителей.
        save_parent_contacts(
            child,
            data.get("parents", []),
        )

        return Response(
            ParticipantSerializer(membership).data
        )

    @transaction.atomic
    def delete(self, request, group_id, participant_id):
        group = self.get_group()

        membership = self.get_participant(
            group,
            participant_id,
        )

        # Не удаляем ребёнка и его историю.
        membership.is_active = False
        membership.removed_at = timezone.now()

        membership.save(
            update_fields=["is_active", "removed_at"]
        )

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )


class GroupParticipantsImportView(GroupTreasurerMixin, APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, group_id):
        group = self.get_group()

        serializer = ParticipantWriteSerializer(
            data=request.data,
            many=True,
        )

        serializer.is_valid(raise_exception=True)

        # Получаем существующих активных участников группы.
        memberships = list(
            GroupMembership.objects
            .filter(group=group, is_active=True)
            .select_related("child")
            .prefetch_related("child__parent_contacts")
        )

        existing = {
            membership.child.full_name.casefold(): membership
            for membership in memberships
        }

        created_count = 0
        updated_count = 0

        for data in serializer.validated_data:
            full_name = data["full_name"]
            key = full_name.casefold()

            membership = existing.get(key)

            if membership:
                child = membership.child

                child.full_name = full_name
                child.save(update_fields=["full_name"])

                save_parent_contacts(
                    child,
                    data.get("parents", []),
                )

                updated_count += 1

            else:
                child = Child.objects.create(
                    full_name=full_name
                )

                membership = GroupMembership.objects.create(
                    group=group,
                    child=child,
                )

                save_parent_contacts(
                    child,
                    data.get("parents", []),
                )

                existing[key] = membership

                created_count += 1

        return Response({
            "message": "Импорт завершён.",
            "created": created_count,
            "updated": updated_count,
        })


class MyChildrenView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        children = (
            Child.objects
            .filter(
                parent_contacts__user=request.user,
                parent_contacts__is_active=True,
            )
            .distinct()
            .order_by("full_name")
        )

        result = [
            {
                "id": str(child.id),
                "name": child.full_name,
            }
            for child in children
        ]

        return Response(result)