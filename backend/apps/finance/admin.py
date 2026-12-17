from django.contrib import admin

from .models import (
    Contribution,
    EstimateItem,
    FundraisingExpense,
    ParticipantCompanions,
    ParticipantDiscount,
    ParticipantRefund,
    ParticipantSettlement,
)


@admin.register(EstimateItem)
class EstimateItemAdmin(admin.ModelAdmin):
    list_display = ("id", "fundraising", "title", "division_rule", "planned")
    list_filter = ("division_rule",)
    search_fields = ("fundraising__name", "title")


@admin.register(Contribution)
class ContributionAdmin(admin.ModelAdmin):
    list_display = ("id", "fundraising", "participant", "date", "amount", "payment_method", "confirmation")
    list_filter = ("confirmation", "payment_method", "date")
    search_fields = ("fundraising__name", "participant__child__full_name")


@admin.register(FundraisingExpense)
class FundraisingExpenseAdmin(admin.ModelAdmin):
    list_display = ("id", "fundraising", "date", "category", "amount", "refund_amount", "payment_source")
    list_filter = ("payment_source", "date")
    search_fields = ("fundraising__name", "category", "description")


admin.site.register(ParticipantCompanions)
admin.site.register(ParticipantDiscount)
admin.site.register(ParticipantRefund)
admin.site.register(ParticipantSettlement)
