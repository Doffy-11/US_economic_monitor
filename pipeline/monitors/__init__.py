"""The monitors of the site. Each one is downloaded, checked and exported on its own.

A module here has STORES (its folders of BLS and BEA files in data/raw), update(refresh), check(), recompute() and
outside(only, refresh); each returns False when a check failed, and then exports nothing.
"""

from pipeline.monitors import activity, inflation, labor

MONITORS = {"inflation": inflation, "labor": labor, "activity": activity}
NAMES = {"inflation": "Inflation", "labor": "Labor market", "activity": "Real activity"}
