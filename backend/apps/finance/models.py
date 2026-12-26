import uuid

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q

from apps.fundraising.models import Fundraising, FundraisingParticipant


MONEY_VALIDATORS = [MinValueValidator(0)]


class ParticipantCompanions(models.Model):
    """Количество сопровождающих конкретного ребёнка в рамках сбора."""

    participant = models.OneToOneField(
        FundraisingParticipant,
        on_delete=models.CASCADE,
        related_name="companion_counts",
        verbose_name="Участник сбора",
    )
    adults = models.PositiveSmallIntegerField("Взрослые сопровождающие", default=0)
    children = models.PositiveSmallIntegerField("Дети-сопровождающие", default=0)
    updated_at = models.DateTimeField("Обновлено", auto_now=True)

    class Meta:
        verbose_name = "Сопровождающие"
        verbose_name_plural = "Сопровождающие"

    def __str__(self):
        return f"{self.participant}: взрослых {self.adults}, детей {self.children}"


class EstimateItem(models.Model):
    """Статья предварительной сметы сбора."""

    DIVISION_RULE_CHOICES = [
        ("equal_participants", "Поровну между участниками сбора"),
        ("equal_children", "Поровну между детьми"),
        ("by_items", "Между всеми участниками и сопровождающими"),
    ]

    fundraising = models.ForeignKey(
        Fundraising,
        on_delete=models.CASCADE,
        related_name="estimate_items",
        verbose_name="Сбор",
    )
    title = models.CharField("Статья затрат", max_length=255)
    division_rule = models.CharField(
        "Правило распределения",
        max_length=30,
        choices=DIVISION_RULE_CHOICES,
        default="equal_participants",
    )
    planned = models.DecimalField(
        "Плановая сумма",
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0.01)],
    )
    created_at = models.DateTimeField("Создано", auto_now_add=True)
    updated_at = models.DateTimeField("Обновлено", auto_now=True)

    class Meta:
        verbose_name = "Статья сметы"
        verbose_name_plural = "Статьи сметы"
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(condition=Q(planned__gt=0), name="estimate_item_planned_positive"),
        ]

    def __str__(self):
        return f"{self.fundraising}: {self.title}"


class ParticipantDiscount(models.Model):
    """Индивидуальная скидка участнику сбора."""

    participant = models.ForeignKey(
        FundraisingParticipant,
        on_delete=models.CASCADE,
        related_name="discounts",
        verbose_name="Участник сбора",
    )
    amount = models.DecimalField(
        "Сумма скидки",
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0.01)],
    )
    reason = models.CharField("Причина", max_length=500, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_participant_discounts",
    )
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Индивидуальная скидка"
        verbose_name_plural = "Индивидуальные скидки"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="participant_discount_positive"),
        ]

    def __str__(self):
        return f"Скидка {self.amount} для {self.participant}"


class Contribution(models.Model):
    """Внесённый за ребёнка взнос."""

    PAYMENT_METHOD_CHOICES = [
        ("cash", "Наличные"),
        ("transfer", "Перевод"),
    ]
    CONFIRMATION_CHOICES = [
        ("pending", "Ожидает подтверждения"),
        ("confirmed", "Подтверждён"),
        ("rejected", "Отклонён"),
    ]

    fundraising = models.ForeignKey(
        Fundraising,
        on_delete=models.PROTECT,
        related_name="contributions",
        verbose_name="Сбор",
    )
    participant = models.ForeignKey(
        FundraisingParticipant,
        on_delete=models.PROTECT,
        related_name="contributions",
        verbose_name="Участник сбора",
    )
    date = models.DateField("Дата взноса")
    amount = models.DecimalField(
        "Сумма",
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0.01)],
    )
    payment_method = models.CharField(
        "Способ оплаты",
        max_length=20,
        choices=PAYMENT_METHOD_CHOICES,
    )
    confirmation = models.CharField(
        "Подтверждение",
        max_length=20,
        choices=CONFIRMATION_CHOICES,
        default="confirmed",
    )
    receipt = models.FileField("Чек", upload_to="fundraising/contributions/%Y/%m/", blank=True, null=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_contributions",
    )
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Взнос"
        verbose_name_plural = "Взносы"
        ordering = ["-date", "-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="contribution_amount_positive"),
        ]

    def __str__(self):
        return f"{self.participant}: {self.amount}"


class FundraisingExpense(models.Model):
    """Фактическая покупка/затрата по сбору."""

    PAYMENT_SOURCE_CHOICES = [
        ("fundraising", "Средства сбора"),
        ("treasurer_personal", "Личные средства казначея"),
    ]

    fundraising = models.ForeignKey(
        Fundraising,
        on_delete=models.PROTECT,
        related_name="expenses",
        verbose_name="Сбор",
    )
    estimate_item = models.ForeignKey(
        EstimateItem,
        on_delete=models.SET_NULL,
        related_name="actual_expenses",
        null=True,
        blank=True,
        verbose_name="Статья предварительной сметы",
    )
    date = models.DateField("Дата расхода")
    category = models.CharField("Статья расхода", max_length=255)
    amount = models.DecimalField(
        "Сумма покупки",
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0.01)],
    )
    refund_amount = models.DecimalField(
        "Возврат от продавца",
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=MONEY_VALIDATORS,
    )
    payment_source = models.CharField(
        "Источник оплаты",
        max_length=30,
        choices=PAYMENT_SOURCE_CHOICES,
        default="fundraising",
    )
    description = models.TextField("Описание", blank=True, default="")
    receipt = models.FileField("Чек", upload_to="fundraising/expenses/%Y/%m/", blank=True, null=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_fundraising_expenses",
    )
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Расход по сбору"
        verbose_name_plural = "Расходы по сбору"
        ordering = ["-date", "-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="fundraising_expense_amount_positive"),
            models.CheckConstraint(condition=Q(refund_amount__gte=0), name="fundraising_expense_refund_nonnegative"),
            models.CheckConstraint(condition=Q(refund_amount__lte=F("amount")), name="fundraising_expense_refund_lte_amount"),
        ]

    @property
    def net_amount(self):
        return self.amount - self.refund_amount

    def __str__(self):
        return f"{self.fundraising}: {self.category} ({self.amount})"


class RefundQuote(models.Model):
    """Устаревшая модель расчёта возврата; новые операции через API отключены."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    participant = models.ForeignKey(
        FundraisingParticipant,
        on_delete=models.CASCADE,
        related_name="refund_quotes",
    )
    fund_balance = models.DecimalField(max_digits=12, decimal_places=2)
    participant_count = models.PositiveIntegerField()
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Расчёт возврата"
        verbose_name_plural = "Расчёты возврата"


class ParticipantRefund(models.Model):
    """Историческая запись возврата; создание новых записей в приложении отключено."""

    participant = models.ForeignKey(
        FundraisingParticipant,
        on_delete=models.PROTECT,
        related_name="refunds",
    )
    fundraising = models.ForeignKey(
        Fundraising,
        on_delete=models.PROTECT,
        related_name="participant_refunds",
    )
    quote = models.OneToOneField(
        RefundQuote,
        on_delete=models.PROTECT,
        related_name="refund",
    )
    date = models.DateField("Дата возврата", auto_now_add=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_participant_refunds",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Возврат участнику"
        verbose_name_plural = "Возвраты участникам"
        ordering = ["-date", "-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="participant_refund_positive"),
        ]


class ParticipantSettlement(models.Model):
    """Фиксирует итоговые начисления после выхода ребёнка из сбора."""

    participant = models.OneToOneField(
        FundraisingParticipant,
        on_delete=models.CASCADE,
        related_name="settlement",
    )
    accrued_at_exit = models.DecimalField(max_digits=12, decimal_places=2)
    refund_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    settled_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Расчёт при выходе участника"
        verbose_name_plural = "Расчёты при выходе участников"
