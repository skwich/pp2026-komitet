from django.conf import settings
from django.db import models
from django.utils import timezone


class ClassGroup(models.Model):
    """Группа, например 5 «А»."""

    name = models.CharField(
        "Название группы",
        max_length=150,
        blank=True,
        default="",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_class_groups",
        verbose_name="Создатель",
    )

    created_at = models.DateTimeField(
        "Дата создания",
        auto_now_add=True,
    )

    class Meta:
        verbose_name = "Группа"
        verbose_name_plural = "Группы"
        ordering = ["id"]

    def __str__(self):
        return self.name or f"Группа №{self.pk}"


class Child(models.Model):
    """Ребёнок, участвующий в одной или нескольких группах."""

    full_name = models.CharField(
        "ФИО ребёнка",
        max_length=255,
    )

    created_at = models.DateTimeField(
        "Дата добавления",
        auto_now_add=True,
    )

    class Meta:
        verbose_name = "Ребёнок"
        verbose_name_plural = "Дети"
        ordering = ["full_name"]

    def __str__(self):
        return self.full_name


class GroupMembership(models.Model):
    """Связь ребёнка с группой."""

    group = models.ForeignKey(
        ClassGroup,
        on_delete=models.PROTECT,
        related_name="memberships",
        verbose_name="Группа",
    )

    child = models.ForeignKey(
        Child,
        on_delete=models.PROTECT,
        related_name="memberships",
        verbose_name="Ребёнок",
    )

    is_active = models.BooleanField(
        "Участвует в группе",
        default=True,
    )

    joined_at = models.DateTimeField(
        "Дата добавления",
        auto_now_add=True,
    )

    removed_at = models.DateTimeField(
        "Дата исключения",
        null=True,
        blank=True,
    )

    class Meta:
        verbose_name = "Участник группы"
        verbose_name_plural = "Участники групп"

        constraints = [
            models.UniqueConstraint(
                fields=["group", "child"],
                name="unique_child_in_group",
            ),
        ]

    def __str__(self):
        return f"{self.child} — {self.group}"


class ParentContact(models.Model):
    """Контакт родителя, связанный с ребёнком."""

    child = models.ForeignKey(
        Child,
        on_delete=models.CASCADE,
        related_name="parent_contacts",
        verbose_name="Ребёнок",
    )

    full_name = models.CharField(
        "ФИО родителя",
        max_length=255,
    )

    phone = models.CharField(
        "Телефон родителя",
        max_length=20,
    )

    # Заполняется позднее после подтверждения личности родителя.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="child_contacts",
        verbose_name="Учётная запись родителя",
    )

    is_active = models.BooleanField(
        "Актуальный контакт",
        default=True,
    )

    created_at = models.DateTimeField(
        "Дата добавления",
        auto_now_add=True,
    )

    class Meta:
        verbose_name = "Контакт родителя"
        verbose_name_plural = "Контакты родителей"

        constraints = [
            models.UniqueConstraint(
                fields=["child", "phone"],
                name="unique_parent_phone_for_child",
            ),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.phone})"


class TreasurerAssignment(models.Model):
    """Назначение пользователя казначеем конкретной группы."""

    group = models.ForeignKey(
        ClassGroup,
        on_delete=models.CASCADE,
        related_name="treasurer_assignments",
        verbose_name="Группа",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="treasurer_assignments",
        verbose_name="Казначей",
    )

    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="made_treasurer_assignments",
        verbose_name="Кем назначен",
    )

    assigned_at = models.DateTimeField(
        "Дата назначения",
        default=timezone.now,
    )

    is_active = models.BooleanField(
        "Назначение активно",
        default=True,
    )

    class Meta:
        verbose_name = "Назначение казначея"
        verbose_name_plural = "Назначения казначеев"

        constraints = [
            models.UniqueConstraint(
                fields=["group", "user"],
                name="unique_treasurer_assignment",
            ),
        ]

    def __str__(self):
        return f"{self.user} — {self.group}"