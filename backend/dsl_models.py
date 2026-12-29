"""Strict Pydantic v2 models mirroring `contracts/query_dsl.schema.json`."""

from __future__ import annotations

from typing import Literal, Union

from pydantic import BaseModel, ConfigDict, Field

DatasetId = Literal[
    "sakernas_202408",
    "susenas_rt_202403",
    "susenas_ind_202403",
    "susenas_mig_202403",
    "susenas_blok41_202403",
    "susenas_blok42_202403",
    "susenas_blok43_202403",
]

IntentType = Literal[
    "aggregate_query",
    "compare_regions",
    "cross_survey_compare",
    "ml_cluster_regions",
    "ml_risk_explanation",
]

MetricKind = Literal[
    "weighted_count",
    "weighted_percentage",
    "weighted_mean",
    "weighted_sum",
    "weighted_median",
    "cross_survey_indicators",
    "cluster_profile",
]

IndicatorMetricKind = Literal[
    "weighted_count",
    "weighted_percentage",
    "weighted_mean",
    "weighted_sum",
]

FilterOp = Literal["eq", "neq", "gt", "gte", "lt", "lte", "in", "not_in", "between", "is_not_null"]
WeightColumn = Literal["WEIGHT", "WERT", "WEIND", "FWT"]
ScalarValue = Union[str, int, float, bool]
FilterValue = Union[ScalarValue, list[ScalarValue], None]


class FilterRule(BaseModel):
    model_config = ConfigDict(extra="forbid")

    field: str = Field(..., pattern=r"^[A-Z][A-Z0-9_]*$")
    op: FilterOp
    value: FilterValue


class ConditionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    logic: Literal["AND", "OR"]
    rules: list[Union[FilterRule, "ConditionGroup"]] = Field(..., min_length=1, max_length=12)


ConditionGroup.model_rebuild()


class MetricSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: MetricKind
    target_field: str | None = Field(default=None, pattern=r"^[A-Z][A-Z0-9_]*$")
    weight_column: WeightColumn | None = None
    numerator_condition: ConditionGroup | None = None
    label: str | None = Field(default=None, max_length=120)


class OrderBySpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    field: Literal["metric_value", "group_key", "sample_count"] = "metric_value"
    direction: Literal["asc", "desc"] = "desc"


class CrossSurveyIndicatorMetric(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: IndicatorMetricKind
    target_field: str | None = Field(default=None, pattern=r"^[A-Z][A-Z0-9_]*$")
    numerator_condition: ConditionGroup | None = None


class CrossSurveyIndicator(BaseModel):
    model_config = ConfigDict(extra="forbid")

    alias: str = Field(..., pattern=r"^[a-z][a-z0-9_]*$")
    dataset: DatasetId
    metric: CrossSurveyIndicatorMetric
    filters: list[FilterRule] = Field(default_factory=list, max_length=20)


class CrossSurveySpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    join_level: Literal["KODE_WILAYAH", "TIPE_DAERAH"]
    indicators: list[CrossSurveyIndicator] = Field(..., min_length=2, max_length=6)


class MLParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tool_name: Literal["riau_region_clustering", "food_insecurity_risk_shap"]
    n_clusters: int | None = Field(default=None, ge=2, le=6)
    region_filter: list[str] | None = None


class QueryDSL(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dsl_version: Literal["1.0.0"] = "1.0.0"
    intent: IntentType
    datasets: list[DatasetId] = Field(..., min_length=1, max_length=2)
    metric: MetricSpec
    filters: list[FilterRule] = Field(default_factory=list, max_length=20)
    group_by: list[str] = Field(default_factory=list, max_length=4)
    order_by: OrderBySpec | None = None
    limit: int = Field(default=20, ge=1, le=50)
    min_sample_threshold: int = Field(default=30, ge=10, le=500)
    cross_survey_spec: CrossSurveySpec | None = None
    ml_params: MLParams | None = None


class QueryExecuteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(..., min_length=3, max_length=1000)
    dsl: QueryDSL
    llm_provider: str | None = Field(default="direct_dsl", max_length=64)


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    response_id: str = Field(..., min_length=8, max_length=128)
    rating: Literal["up", "down"]
    comment: str | None = Field(default=None, max_length=500)
