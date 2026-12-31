"""Request/response Pydantic models for Auth, Chat Sessions, and Admin endpoints."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

UserRole = Literal["admin", "analis_opd", "pimpinan"]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=1, max_length=200)


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=200)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=200)
    role: UserRole = "analis_opd"
    opd_name: str = Field(..., min_length=2, max_length=150)


class CreateChatSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1, max_length=160)


class AppendChatMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sender: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=10000)
    response_id: str | None = Field(default=None, max_length=128)


class UpdateSDCSettingsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    min_sample_threshold: int = Field(..., ge=10, le=500)
    low_sample_warning_threshold: int = Field(..., ge=20, le=1000)


class ExportBriefRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: Literal["markdown", "html"] = "html"
    insight: dict
