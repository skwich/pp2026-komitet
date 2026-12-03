import re

from rest_framework import serializers

from apps.accounts.phone import normalize_phone

from .models import (
    ClassGroup,
    GroupMembership,
    ParentContact,
)


def normalize_phone(value):
    """Приводит номер телефона к единому формату."""

    return re.sub(r"[\s()-]", "", value)


class GroupSummarySerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    participantsCount = serializers.IntegerField(
        source="active_participants_count",
        read_only=True,
    )

    class Meta:
        model = ClassGroup
        fields = ("id", "name", "participantsCount")


class ParentContactSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    fullName = serializers.CharField(
        source="full_name",
        read_only=True,
    )

    class Meta:
        model = ParentContact
        fields = ("id", "fullName", "phone")


class ParticipantSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    childName = serializers.CharField(
        source="child.full_name",
        read_only=True,
    )

    parents = serializers.SerializerMethodField()

    class Meta:
        model = GroupMembership
        fields = ("id", "childName", "parents")

    def get_parents(self, obj):
        contacts = obj.child.parent_contacts.filter(
            is_active=True
        )

        return ParentContactSerializer(
            contacts,
            many=True,
        ).data


class GroupDetailSerializer(serializers.ModelSerializer):
    participants = serializers.SerializerMethodField()

    class Meta:
        model = ClassGroup
        fields = ("name", "participants")

    def get_participants(self, obj):
        memberships = (
            obj.memberships
            .filter(is_active=True)
            .select_related("child")
            .prefetch_related("child__parent_contacts")
        )

        return ParticipantSerializer(
            memberships,
            many=True,
        ).data


class ParentContactInputSerializer(serializers.Serializer):
    fullName = serializers.CharField(
        source="full_name",
        max_length=255,
    )

    phone = serializers.CharField(
        max_length=20,
    )

    def validate_fullName(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Введите ФИО родителя."
            )

        return value

    def validate_phone(self, value):
        try:
            return normalize_phone(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error))


class ParticipantWriteSerializer(serializers.Serializer):
    childName = serializers.CharField(
        source="full_name",
        max_length=255,
    )

    parents = ParentContactInputSerializer(
        many=True,
        required=False,
    )

    def validate_childName(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Введите ФИО ребёнка."
            )

        return value

    def validate_parents(self, parents):
        phones = [parent["phone"] for parent in parents]

        if len(phones) != len(set(phones)):
            raise serializers.ValidationError(
                "Один и тот же номер телефона указан несколько раз."
            )

        return parents


class GroupRenameSerializer(serializers.Serializer):
    name = serializers.CharField(
        max_length=150,
        allow_blank=False,
    )

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Название группы не может быть пустым."
            )

        return value