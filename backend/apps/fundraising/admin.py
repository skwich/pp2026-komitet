from django.contrib import admin

from .models import (
    Fundraising,
    FundraisingGroup,
    FundraisingParticipant,
)


@admin.register(Fundraising)
class FundraisingAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "fundraiser_type",
        "status",
        "due_date",
        "payment_mode",
        "published_at",
    )

    list_filter = (
        "fundraiser_type",
        "status",
        "payment_mode",
    )

    search_fields = (
        "name",
        "recipient",
    )

    readonly_fields = (
        "published_at",
    )


@admin.register(FundraisingGroup)
class FundraisingGroupAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "fundraising",
        "group",
    )

    list_filter = ("group",)


@admin.register(FundraisingParticipant)
class FundraisingParticipantAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "fundraising_group",
        "child",
        "is_participating",
    )

    list_filter = ("is_participating",)
    search_fields = ("child__full_name",)