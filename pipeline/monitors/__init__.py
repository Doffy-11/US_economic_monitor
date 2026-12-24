"""The monitors of the site. Each one is downloaded, checked and exported on its own.

A module here has update(refresh), check() and, if it has outside sources, outside(only, refresh);
each returns False when a check failed, and then exports nothing.
"""

from pipeline.monitors import activity, inflation, labor

MONITORS = {"inflation": inflation, "labor": labor, "activity": activity}
NAMES = {"inflation": "Inflation", "labor": "Labor market", "activity": "Real activity"}
