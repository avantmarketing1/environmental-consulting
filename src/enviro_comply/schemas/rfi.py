"""Pydantic schemas for Lismore City Council Request for Information (RFI) Response Letters."""

from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

from enviro_comply.schemas.ossm import ConsultantDetails


class RFIResponseItem(BaseModel):
    item_number: str = Field(default="1")
    council_topic: str = Field(default="Planning / Environmental Query")
    statutory_clause: str = Field(default="Lismore LEP 2012 / DCP")
    council_request: str
    consultant_response: str
    supporting_attachment: str = Field(default="See attached revised report/plan")
    status: Literal["ADDRESSED", "CLIENT_INPUT_NEEDED", "SPECIALIST_PENDING"] = "ADDRESSED"


class RFIResponseInput(BaseModel):
    project_ref: str = "FTF-RFI-001"
    assessment_date: date = Field(default_factory=date.today)
    applicant_name: str
    site_address: str
    lot_number: str
    plan_label: str
    lga: str = "Lismore City Council"
    council_da_ref: str = Field(default="DA2026/0000")
    rfi_date: Optional[str] = None
    council_officer: Optional[str] = Field(default="Development Assessment Officer, Lismore City Council")
    proposal_title: str = "Development Application — Response to Request for Information (RFI)"
    cover_summary: str = (
        "On behalf of the applicant, Field To Forest Environmental Consulting provides the following structured "
        "item-by-item response addressing all matters raised in Council's Request for Information."
    )
    items: list[RFIResponseItem] = Field(default_factory=list)
    attached_documents: list[str] = Field(default_factory=list)
    consultant: ConsultantDetails = Field(
        default_factory=lambda: ConsultantDetails(
            name="Field To Forest Environmental Consulting",
            qualification="B.App.Sci. (Natural Resource Management)",
            company="Field To Forest",
            email="consulting@fieldtoforestfarm.com.au",
            postal_address="Lismore NSW 2480",
        )
    )
