from decimal import Decimal

from rest_framework import serializers

from .models import EstimateItem, FundraisingExpense, Contribution


class EstimateItemWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255)
    division_rule = serializers.ChoiceField(choices=[
        "equal_participants",
        "equal_children",
        "by_items",
    ])
    planned = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Введите название статьи затрат.")
        return value


class ParticipantDiscountWriteSerializer(serializers.Serializer):
    participant_id = serializers.IntegerField(min_value=1)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")

    def validate_reason(self, value):
        return value.strip()


class CompanionWriteSerializer(serializers.Serializer):
    adults = serializers.IntegerField(min_value=0, max_value=100)
    children = serializers.IntegerField(min_value=0, max_value=100)


class ExpenseWriteSerializer(serializers.Serializer):
    date = serializers.DateField()
    category = serializers.CharField(max_length=255)
    estimate_item_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    source = serializers.CharField(max_length=100, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    refund_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
        default=Decimal("0.00"),
    )
    payment_source = serializers.ChoiceField(choices=["fundraising", "treasurer_personal"])
    receipt = serializers.FileField(required=False, allow_null=True)

    def validate_category(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Укажите статью расхода.")
        return value

    def validate(self, attrs):
        if attrs.get("refund_amount", Decimal("0.00")) > attrs["amount"]:
            raise serializers.ValidationError({
                "refund_amount": "Сумма возврата не может быть больше суммы покупки."
            })
        receipt = attrs.get("receipt")
        if receipt and receipt.size > 10 * 1024 * 1024:
            raise serializers.ValidationError({"receipt": "Размер чека не должен превышать 10 МБ."})
        if receipt and not receipt.name.lower().endswith((".pdf", ".jpg", ".jpeg", ".png", ".webp")):
            raise serializers.ValidationError({"receipt": "Поддерживаются PDF, JPG, PNG и WEBP."})
        return attrs


class ContributionWriteSerializer(serializers.Serializer):
    date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    payment_method = serializers.ChoiceField(choices=["cash", "transfer"])
    receipt = serializers.FileField(required=False, allow_null=True)

    def validate_receipt(self, receipt):
        if receipt and receipt.size > 10 * 1024 * 1024:
            raise serializers.ValidationError("Размер чека не должен превышать 10 МБ.")
        if receipt and not receipt.name.lower().endswith((".pdf", ".jpg", ".jpeg", ".png", ".webp")):
            raise serializers.ValidationError("Поддерживаются PDF, JPG, PNG и WEBP.")
        return receipt


class ParentContributionWriteSerializer(serializers.Serializer):
    participant_id = serializers.IntegerField(min_value=1)
    date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    payment_method = serializers.ChoiceField(choices=["cash", "transfer"], default="transfer")
    receipt = serializers.FileField(required=True)

    def validate_receipt(self, receipt):
        if receipt.size > 10 * 1024 * 1024:
            raise serializers.ValidationError("Размер чека не должен превышать 10 МБ.")
        if not receipt.name.lower().endswith((".pdf", ".jpg", ".jpeg", ".png", ".webp")):
            raise serializers.ValidationError("Поддерживаются PDF, JPG, PNG и WEBP.")
        return receipt


class ContributionConfirmationSerializer(serializers.Serializer):
    confirmation = serializers.ChoiceField(choices=["confirmed", "rejected"])


class ExpenseReadSerializer(serializers.ModelSerializer):
    source = serializers.SerializerMethodField()
    receipt_url = serializers.SerializerMethodField()
    net_amount = serializers.SerializerMethodField()
    estimate_item_id = serializers.IntegerField(read_only=True)
    estimate_item_title = serializers.SerializerMethodField()

    class Meta:
        model = FundraisingExpense
        fields = (
            "id",
            "date",
            "category",
            "estimate_item_id",
            "estimate_item_title",
            "amount",
            "source",
            "description",
            "refund_amount",
            "payment_source",
            "receipt_url",
            "net_amount",
        )

    def get_source(self, obj):
        return obj.get_payment_source_display()

    def get_receipt_url(self, obj):
        if not obj.receipt:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(
                f"/api/fundraisings/{obj.fundraising_id}/expenses/{obj.id}/receipt/"
            )
        return None

    def get_net_amount(self, obj):
        return f"{obj.net_amount:.2f}"

    def get_estimate_item_title(self, obj):
        return obj.estimate_item.title if obj.estimate_item_id else None


class ContributionReadSerializer(serializers.ModelSerializer):
    child_name = serializers.CharField(source="participant.child.full_name", read_only=True)
    receipt_url = serializers.SerializerMethodField()

    class Meta:
        model = Contribution
        fields = ("id", "child_name", "date", "confirmation", "amount", "receipt_url", "payment_method")

    def get_receipt_url(self, obj):
        if not obj.receipt:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(
                f"/api/fundraisings/{obj.fundraising_id}/contributions/{obj.id}/receipt/"
            )
        return None
