"""Lyria 4 boundary: Developer API only; no images or arbitrary upstream IDs."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class Lyria4Request(BaseModel):
    model_config = ConfigDict(extra='forbid')
    mode: Literal['new', 'style', 'arrange', 'edit'] = 'new'
    prompt: str = Field(min_length=1, max_length=8000)
    lyrics: str = Field(default='', max_length=4000)
    instrumental: bool = False
    format: Literal['mp3', 'wav'] = 'mp3'
    reference: str = Field(default='', max_length=28_000_000)
    reference_mime: Literal['audio/mpeg', 'audio/wav'] = 'audio/mpeg'
    reference_instrumental: bool = False
    previous_ticket: str = Field(default='', max_length=3000)
