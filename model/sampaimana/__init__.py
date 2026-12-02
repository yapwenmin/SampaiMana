import os

# Gradient boosting on a few thousand rows runs faster on 2 threads than on all cores,
# because thread start-up costs more than the work. Must be set before sklearn loads.
os.environ.setdefault("OMP_NUM_THREADS", "2")
