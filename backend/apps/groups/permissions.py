from django.shortcuts import get_object_or_404

from .models import ClassGroup


class GroupTreasurerMixin:
    """
    Предоставляет доступ к группе только её действующему казначею.
    """

    def get_group(self):
        return get_object_or_404(
            ClassGroup.objects.filter(
                treasurer_assignments__user=self.request.user,
                treasurer_assignments__is_active=True,
            ).distinct(),
            pk=self.kwargs["group_id"],
        )