from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Any, Dict
import uuid
from datetime import datetime, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Landmark(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str
    lat: float
    lng: float


class LocationIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    name: str
    color: str
    geojson: Dict[str, Any]
    source: Optional[str] = None  # "nominatim" | "custom" | "imported"
    landmarks: List[Landmark] = []


class LocationOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str
    color: str
    geojson: Dict[str, Any]
    source: Optional[str] = None
    landmarks: List[Landmark] = []
    created_at: str
    updated_at: str


@api_router.get("/")
async def root():
    return {"message": "Geo Boundary API"}


@api_router.get("/locations", response_model=List[LocationOut])
async def list_locations():
    docs = await db.locations.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return docs


@api_router.post("/locations", response_model=LocationOut)
async def create_location(payload: LocationIn):
    # Enforce unique color
    existing = await db.locations.find_one({"color": payload.color}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=409, detail=f"Color {payload.color} already used by another boundary")

    now = _now_iso()
    doc = {
        "id": str(uuid.uuid4()),
        "name": payload.name,
        "color": payload.color,
        "geojson": payload.geojson,
        "source": payload.source,
        "landmarks": [lm.model_dump() for lm in payload.landmarks],
        "created_at": now,
        "updated_at": now,
    }
    await db.locations.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/locations/{location_id}", response_model=LocationOut)
async def get_location(location_id: str):
    doc = await db.locations.find_one({"id": location_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Location not found")
    return doc


@api_router.put("/locations/{location_id}", response_model=LocationOut)
async def update_location(location_id: str, payload: LocationIn):
    # Enforce unique color across other locations
    conflict = await db.locations.find_one(
        {"color": payload.color, "id": {"$ne": location_id}}, {"_id": 0}
    )
    if conflict:
        raise HTTPException(status_code=409, detail=f"Color {payload.color} already used by another boundary")

    existing = await db.locations.find_one({"id": location_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Location not found")

    update_doc = {
        "name": payload.name,
        "color": payload.color,
        "geojson": payload.geojson,
        "source": payload.source,
        "landmarks": [lm.model_dump() for lm in payload.landmarks],
        "updated_at": _now_iso(),
    }
    await db.locations.update_one({"id": location_id}, {"$set": update_doc})
    merged = {**existing, **update_doc}
    return merged


@api_router.delete("/locations/{location_id}")
async def delete_location(location_id: str):
    result = await db.locations.delete_one({"id": location_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    return {"deleted": True, "id": location_id}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
