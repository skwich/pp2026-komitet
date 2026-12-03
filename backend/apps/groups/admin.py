from django.contrib import admin

from .models import (
    ClassGroup,
    Child,
    GroupMembership,
    ParentContact,
    TreasurerAssignment,
)


@admin.register(ClassGroup)
class ClassGroupAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "created_by",
        "created_at",
    )

    search_fields = ("name",)


@admin.register(Child)
class ChildAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "full_name",
        "created_at",
    )

    search_fields = ("full_name",)


@admin.register(GroupMembership)
class GroupMembershipAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "group",
        "child",
        "is_active",
        "joined_at",
        "removed_at",
    )

    list_filter = ("is_active",)


@admin.register(ParentContact)
class ParentContactAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "full_name",
        "phone",
        "child",
        "user",
        "is_active",
    )

    search_fields = (
        "full_name",
        "phone",
    )

    list_filter = ("is_active",)


@admin.register(TreasurerAssignment)
class TreasurerAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "group",
        "assigned_by",
        "assigned_at",
        "is_active",
    )

    list_filter = ("is_active",)
    search_fields = (
        "user__full_name",
        "group__name",
    )