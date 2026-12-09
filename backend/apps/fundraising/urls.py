from django.urls import path

from .views import FundraisingListCreateView


urlpatterns = [
    path(
        "",
        FundraisingListCreateView.as_view(),
        name="fundraising-list-create",
    ),
]