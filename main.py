import uvicorn
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import create_engine, Column, Integer, String, Float, ForeignKey
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session, relationship
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from pydantic import BaseModel  # Import esențial pentru validare

# --- CONFIGURARE BAZĂ DE DATE ---
SQLALCHEMY_DATABASE_URL = "sqlite:///./sdai_v2.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# --- MODELE PREDICATIVE (Pydantic) ---
# Acesta asigură că FastAPI înțelege exact ce primește de la React
class GlobalSimInput(BaseModel):
    value: int

# --- MODELE DATA (SQLAlchemy) ---
class Zone(Base):
    __tablename__ = "zones"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    description = Column(String, default="Industrial Unit")
    pos_x = Column(Float)
    pos_y = Column(Float)
    is_emergency = Column(Integer, default=0) 
    devices = relationship("Device", back_populates="zone", cascade="all, delete-orphan")

class Device(Base):
    __tablename__ = "devices"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    type = Column(String)
    status = Column(String, default="NORMAL")
    current_value = Column(Integer, default=20)
    config_limit = Column(Integer, default=50)
    zone_id = Column(Integer, ForeignKey("zones.id"))
    zone = relationship("Zone", back_populates="devices")

class Log(Base):
    __tablename__ = "logs"
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(String)
    message = Column(String)

Base.metadata.create_all(bind=engine)

# --- INITIALIZARE API ---
app = FastAPI(title="SDAI API V2")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try: yield db
    finally: db.close()

def add_log(db: Session, msg: str):
    new_log = Log(timestamp=datetime.now().isoformat(), message=msg)
    db.add(new_log)
    db.commit()

# --- RUTE ---

@app.get("/api/zones")
def get_zones(db: Session = Depends(get_db)):
    return db.query(Zone).all()

@app.post("/api/zones")
def create_zone(data: dict, db: Session = Depends(get_db)):
    new_zone = Zone(name=data['name'], pos_x=data['pos_x'], pos_y=data['pos_y'])
    db.add(new_zone)
    db.commit()
    add_log(db, f"Zonă nouă creată: {data['name']}")
    return {"status": "success"}

@app.put("/api/zones/{id}/move")
def move_zone(id: int, data: dict, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == id).first()
    if not zone: raise HTTPException(404)
    zone.pos_x = data['pos_x']
    zone.pos_y = data['pos_y']
    db.commit()
    return {"status": "moved"}

@app.delete("/api/zones/{id}")
def delete_zone(id: int, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == id).first()
    if not zone: raise HTTPException(404)
    db.delete(zone)
    db.commit()
    add_log(db, f"Zona {zone.name} a fost eliminată.")
    return {"status": "deleted"}

@app.post("/api/zones/{id}/panic")
def zone_panic(id: int, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == id).first()
    zone.is_emergency = 1
    for d in zone.devices:
        if d.type == "Sprinkler": d.status = "ACTIV"
        elif d.type == "Ventilator": d.status = "OFF"
        else: d.status = "ALARMĂ"
    db.commit()
    add_log(db, f"CRITICAL: Incendiu detectat în {zone.name}!")
    return {"status": "emergency_triggered"}

@app.post("/api/zones/{id}/shutdown")
def zone_reset(id: int, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == id).first()
    zone.is_emergency = 0
    for d in zone.devices:
        d.status = "NORMAL"
    db.commit()
    add_log(db, f"Sistem resetat în zona {zone.name}.")
    return {"status": "system_restored"}

@app.get("/api/zones/{id}/devices")
def get_devices(id: int, db: Session = Depends(get_db)):
    return db.query(Device).filter(Device.zone_id == id).all()

@app.post("/api/devices")
def add_device(data: dict, db: Session = Depends(get_db)):
    dev = Device(name=data['name'], type=data['type'], zone_id=data['zone_id'])
    db.add(dev)
    db.commit()
    add_log(db, f"Echipament instalat: {data['type']} în zona ID {data['zone_id']}")
    return {"status": "installed"}

@app.post("/api/devices/{id}/update-value")
def update_device_value(id: int, data: dict, db: Session = Depends(get_db)):
    dev = db.query(Device).filter(Device.id == id).first()
    if not dev: raise HTTPException(404)
    new_val = int(data['value'])
    dev.current_value = new_val
    dev.status = "ALARMĂ" if new_val >= dev.config_limit else "NORMAL"
    db.commit()
    return {"status": "updated"}

# --- RUTA SIMULARE GLOBALĂ (CORECȚIE) ---

@app.post("/api/simulate-global")
def simulate_global(input_data: GlobalSimInput, db: Session = Depends(get_db)):
    try:
        val = input_data.value
        
        # 1. Mai întâi actualizăm toți senzorii
        devices = db.query(Device).all()
        for dev in devices:
            dev.current_value = val
            if val >= dev.config_limit:
                dev.status = "ALARMĂ"
            else:
                dev.status = "NORMAL"
        
        db.commit() # Salvăm starea senzorilor pentru a putea verifica zonele

        # 2. Actualizăm zonele în funcție de starea senzorilor din ele
        zones = db.query(Zone).all()
        for z in zones:
            # Verificăm dacă există măcar un senzor în ALARMĂ în această zonă
            has_alarm = any(d.status == "ALARMĂ" for d in z.devices)
            
            if has_alarm:
                z.is_emergency = 1
            else:
                z.is_emergency = 0
            
        db.commit()
        add_log(db, f"Simulare globală: Cota {val}. Verificare alarme pe zone...")
        return {"status": "success", "val": val}
        
    except Exception as e:
        db.rollback()
        print(f"Eroare: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
@app.post("/api/reset-all")
def reset_all(db: Session = Depends(get_db)):
    try:
        # Resetăm toți senzorii
        devices = db.query(Device).all()
        for dev in devices:
            dev.current_value = 20
            dev.status = "NORMAL"
        
        # Resetăm toate zonele
        zones = db.query(Zone).all()
        for z in zones:
            z.is_emergency = 0
            
        db.commit()
        add_log(db, "SISTEM RESETAT COMPLET: Toate valorile au fost aduse la zero.")
        return {"status": "success"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    # --- ACEASTA ESTE RUTA CARE ÎȚI LIPSEȘTE ---
@app.post("/api/reset-all")
def reset_all(db: Session = Depends(get_db)):
    try:
        # 1. Resetăm valorile tuturor dispozitivelor
        devices = db.query(Device).all()
        for dev in devices:
            dev.current_value = 20
            dev.status = "NORMAL"
        
        # 2. Resetăm starea de urgență a zonelor
        zones = db.query(Zone).all()
        for z in zones:
            z.is_emergency = 0
            
        db.commit()
        add_log(db, "SISTEM RESETAT COMPLET")
        return {"status": "success"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
@app.get("/api/logs")
def get_logs(db: Session = Depends(get_db)):
    return db.query(Log).order_by(Log.id.desc()).limit(20).all()

@app.post("/api/login")
def login(data: dict):
    if data.get('username') == "admin" and data.get('password') == "123":
        return {"status": "success", "username": "Administrator"}
    return {"status": "error"}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)