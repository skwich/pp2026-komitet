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
    """Данные для таблицы «Сборы». Финансы пока не ведутся."""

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
        return None

    def get_spent(self, obj):
        return None

    def get_balance(self, obj):
        return None


class FundraisingCardSerializer(serializers.ModelSerializer):
    """Данные для карточки конкретного сбора."""

    id = serializers.IntegerField(read_only=True)
    title = serializers.CharField(source="name", read_only=True)
    accrued = serializers.SerializerMethodField()
    paid = serializers.SerializerMethodField()
    spent = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()

    class Meta:
        model = Fundraising
        fields = (
            "id",
            "title",
            "status",
            "accrued",
            "paid",
            "spent",
            "remaining",
        )

    def get_accrued(self, obj):
        return None

    def get_paid(self, obj):
        return None

    def get_spent(self, obj):
        return None

    def get_remaining(self, obj):
        return None


class FundraisingParticipantSerializer(serializers.Serializer):
    """Участник именно этого сбора, а не все участники его группы."""

    id = serializers.CharField(read_only=True)
    child_name = serializers.CharField(source="child.full_name", read_only=True)
    accrued = serializers.SerializerMethodField()
    paid = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()

    def get_accrued(self, obj):
        return None

    def get_paid(self, obj):
        return None

    def get_remaining(self, obj):
        return None

