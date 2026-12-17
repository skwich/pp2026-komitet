from django.contrib import admin
from django.urls import include, path

from apps.groups.views import MyChildrenView
from apps.finance.views import ParentChildrenOverviewView, ParentFamilyAccountView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/groups/", include("apps.groups.urls")),
    path("api/fundraisings/", include("apps.fundraising.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/children/mine/", MyChildrenView.as_view()),
    path("api/children/mine/overview/", ParentChildrenOverviewView.as_view()),
    path("api/children/mine/account/", ParentFamilyAccountView.as_view()),
]

