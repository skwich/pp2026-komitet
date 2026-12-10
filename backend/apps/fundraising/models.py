from django.db import models

from apps.groups.models import TreasurerAssignment, ClassGroup, Child


class Fundraising(models.Model):
    """Основная информация о сборе."""

    TYPE_CHOICES = [
        ("class-fund", "Фонд класса"),
        ("targeted", "Целевой сбор"),
        ("global", "Глобальный сбор"),
    ]

    STATUS_CHOICES = [
        ("draft", "Черновик"),
        ("active", "Идёт сбор"),
        ("closed", "Закрыт"),
    ]

    PAYMENT_MODE_CHOICES = [
        ("before-purchases", "До покупок"),
        ("reimbursement", "Возместить расходы"),
    ]

    CALCULATION_BASIS_CHOICES = [
        ("estimate", "По смете"),
        ("actual-expenses", "По фактическим расходам"),
    ]

    name = models.CharField(
        "Название сбора",
        max_length=255,
    )

    fundraiser_type = models.CharField(
        "Тип сбора",
        max_length=30,
        choices=TYPE_CHOICES,
    )

    status = models.CharField(
        "Статус",
        max_length=20,
        choices=STATUS_CHOICES,
        default="draft",
    )

    due_date = models.DateField(
        "Срок оплаты",
    )

    # Порядок финансирования из ERD.
    payment_mode = models.CharField(
        "Порядок финансирования",
        max_length=30,
        choices=PAYMENT_MODE_CHOICES,
    )

    # Определяется на основании выбранного порядка финансирования.
    calculation_basis = models.CharField(
        "Основание расчёта",
        max_length=30,
        choices=CALCULATION_BASIS_CHOICES,
    )

    # Казначей, от имени которого создан сбор.
    treasurer_assignment = models.ForeignKey(
        TreasurerAssignment,
        on_delete=models.PROTECT,
        related_name="fundraisings",
        verbose_name="Назначение казначея",
    )

    payment_method = models.CharField(
        "Способ оплаты",
        max_length=100,
        blank=True,
        default="",
    )

    recipient = models.CharField(
        "ФИО получателя",
        max_length=255,
        blank=True,
        default="",
    )

    payment_url = models.URLField(
        "Ссылка для оплаты",
        blank=True,
        default="",
    )

    payment_phone = models.CharField(
        "Телефон получателя",
        max_length=20,
        blank=True,
        default="",
    )

    bank = models.CharField(
        "Банк получателя",
        max_length=150,
        blank=True,
        default="",
    )

    published_at = models.DateTimeField(
        "Дата публикации",
        null=True,
        blank=True,
    )

    closed_at = models.DateTimeField(
        "Дата закрытия",
        null=True,
        blank=True,
    )

    class Meta:
        verbose_name = "Сбор"
        verbose_name_plural = "Сборы"
        ordering = ["-published_at"]

    def __str__(self):
        return self.name


class FundraisingGroup(models.Model):
    """Связь сбора с выбранной группой."""

    fundraising = models.ForeignKey(
        Fundraising,
        on_delete=models.CASCADE,
        related_name="fundraising_groups",
        verbose_name="Сбор",
    )

    group = models.ForeignKey(
        ClassGroup,
        on_delete=models.PROTECT,
        related_name="fundraising_groups",
        verbose_name="Группа",
    )

    class Meta:
        verbose_name = "Группа сбора"
        verbose_name_plural = "Группы сбора"

        constraints = [
            models.UniqueConstraint(
                fields=["fundraising", "group"],
                name="unique_group_in_fundraising",
            ),
        ]

    def __str__(self):
        return f"{self.fundraising} — {self.group}"


class FundraisingParticipant(models.Model):
    """Карточка ребёнка в конкретной группе конкретного сбора."""

    fundraising_group = models.ForeignKey(
        FundraisingGroup,
        on_delete=models.CASCADE,
        related_name="participants",
        verbose_name="Группа сбора",
    )

    child = models.ForeignKey(
        Child,
        on_delete=models.PROTECT,
        related_name="fundraising_participations",
        verbose_name="Ребёнок",
    )

    is_participating = models.BooleanField(
        "Участвует в сборе",
        default=True,
    )

    class Meta:
        verbose_name = "Карточка участника"
        verbose_name_plural = "Карточки участников"

        constraints = [
            models.UniqueConstraint(
                fields=["fundraising_group", "child"],
                name="unique_child_in_fundraising_group",
            ),
        ]

    def __str__(self):
        return f"{self.child} — {self.fundraising_group.fundraising}"