import re

from rest_framework import serializers

from apps.accounts.phone import normalize_phone

from .models import Fundraising


class FundraisingCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)

    dueDate = serializers.DateField(
        input_formats=["%Y-%m-%d"],
    )

    fundraiserType = serializers.ChoiceField(
        choices=[
            "class-fund",
            "targeted",
            "global",
        ],
    )

    paymentMode = serializers.ChoiceField(
        choices=[
            "before-purchases",
            "reimbursement",
        ],
    )

    groupIds = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )

    participantIds = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )

    recipient = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )

    paymentUrl = serializers.URLField(
        required=False,
        allow_blank=True,
        default="",
    )

    paymentPhone = serializers.CharField(
        max_length=30,
        required=False,
        allow_blank=True,
        default="",
    )

    bank = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
        default="",
    )

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Введите название сбора."
            )

        return value

    def validate_groupIds(self, value):
        if len(value) != len(set(value)):
            raise serializers.ValidationError(
                "Одна группа указана несколько раз."
            )

        return value

    def validate_participantIds(self, value):
        if len(value) != len(set(value)):
            raise serializers.ValidationError(
                "Один участник указан несколько раз."
            )

        return value

    def validate_recipient(self, value):
        return value.strip()

    def validate_paymentPhone(self, value):
        if not value.strip():
            return ""

        try:
            return normalize_phone(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error))

    def validate(self, attrs):
        if not attrs["name"]:
            raise serializers.ValidationError({
                "name": "Введите название сбора."
            })

        return attrs


class FundraisingSummarySerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    dueDate = serializers.DateField(
        source="due_date",
        format="%Y-%m-%d",
        read_only=True,
    )

    fundraiserType = serializers.CharField(
        source="fundraiser_type",
        read_only=True,
    )

    collected = serializers.SerializerMethodField()
    spent = serializers.SerializerMethodField()
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Fundraising
        fields = (
            "id",
            "name",
            "dueDate",
            "fundraiserType",
            "status",
            "collected",
            "spent",
            "balance",
        )

    def get_collected(self, obj):
        # Подключим после реализации взносов.
        return None

    def get_spent(self, obj):
        # Подключим после реализации расходов.
        return None

    def get_balance(self, obj):
        # Подключим после реализации финансового учёта.
        return None