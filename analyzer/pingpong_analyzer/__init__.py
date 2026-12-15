"""PingPong Lab local Python CV/ML video telemetry analyzer."""

__version__ = "0.1.0"

from .calibration import TABLE_LENGTH_MM, TABLE_WIDTH_MM, TableCalibrator
from .pipeline import PipelineConfig, TableTennisPipeline
from .schema import TelemetryAnalysisBundle

__all__ = [
    "__version__",
    "TABLE_WIDTH_MM",
    "TABLE_LENGTH_MM",
    "TableCalibrator",
    "PipelineConfig",
    "TableTennisPipeline",
    "TelemetryAnalysisBundle",
]
