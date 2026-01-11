import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldAlert, Activity, 
  LogOut, ChevronLeft, Trash2, Flame, Fan, Zap, RefreshCcw, X, Power, PowerOff
} from 'lucide-react';
import 'bootstrap/dist/css/bootstrap.min.css';
import './App.css';

const API_URL = "http://127.0.0.1:8000/api";

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('map'); 
  const [zones, setZones] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);
  const [zoneDevices, setZoneDevices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  
  const [globalSimValue, setGlobalSimValue] = useState(50);
  const [placementMode, setPlacementMode] = useState(false);
  const [showAddZone, setShowAddZone] = useState(false);
  const [newCoords, setNewCoords] = useState({ x: 0, y: 0 });
  const [newZoneName, setNewZoneName] = useState("");
  const [newDev, setNewDev] = useState({ type: "Senzor Gaz" });

  const fetchData = useCallback(async () => {
    try {
      const resZones = await axios.get(`${API_URL}/zones`);
      setZones(resZones.data);
      const resLogs = await axios.get(`${API_URL}/logs`);
      setLogs(resLogs.data);

      if (selectedZone) {
        const resDevs = await axios.get(`${API_URL}/zones/${selectedZone.id}/devices`);
        setZoneDevices(resDevs.data);
        const current = resZones.data.find(z => z.id === selectedZone.id);
        if (current) setSelectedZone(current);
      }
    } catch (e) { console.error("Sync error", e); }
  }, [selectedZone]);

  useEffect(() => {
    if (user) {
      fetchData();
      const interval = setInterval(fetchData, 3000);
      return () => clearInterval(interval);
    }
  }, [user, fetchData]);

  const handleLogin = async (e) => {
    if(e) e.preventDefault();
    try {
      const res = await axios.post(`${API_URL}/login`, credentials);
      if (res.data.status === "success") setUser(res.data);
      else alert("Acces Refuzat!");
    } catch (e) { alert("Server offline!"); }
  };

  const handleGlobalSimulate = async () => {
    try {
      const val = parseInt(globalSimValue, 10);
      await axios.post(`${API_URL}/simulate-global`, { value: val });
      fetchData();
    } catch (e) { alert("Eroare la simulare!"); }
  };

  const handleFullReset = async () => {
    if (window.confirm("Resetezi toți senzorii la valorile sigure?")) {
      try {
        await axios.post(`${API_URL}/reset-all`);
        setGlobalSimValue(20); 
        fetchData();
      } catch (e) { alert("Eroare la resetare!"); }
    }
  };

  const handleSaveZone = async () => {
    if(!newZoneName.trim()) return;
    try {
      await axios.post(`${API_URL}/zones`, { 
        name: newZoneName, 
        pos_x: parseFloat(newCoords.x), 
        pos_y: parseFloat(newCoords.y) 
      });
      setNewZoneName("");
      setShowAddZone(false);
      setTimeout(fetchData, 500); 
    } catch (e) { 
      alert("Eroare la salvare!");
    }
  };

  const handleAddDevice = async () => {
    if (!selectedZone) return;
    await axios.post(`${API_URL}/devices`, { 
      name: `${newDev.type}`, 
      type: newDev.type, 
      zone_id: selectedZone.id 
    });
    fetchData(); 
  };

  const deleteZone = async (id) => {
    if(window.confirm("CONFIRM ȘTERGEREA ZONEI?")) {
      await axios.delete(`${API_URL}/zones/${id}`);
      setView('map'); 
      setSelectedZone(null);
      fetchData();
    }
  };

  const is112Active = zones.filter(z => z.is_emergency).length >= 2;

  if (!user) {
    return (
      <div className="industrial-login">
        <div className="scanner-line"></div> 
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="login-panel">
          <h1 className="cyber-title text-center">SDAI</h1>
          <div className="input-group-cyber">
            <input className="cyber-input mb-3" placeholder="OPERATOR ID" onChange={e => setCredentials({...credentials, username: e.target.value})} />
          </div>
          <div className="input-group-cyber">
            <input className="cyber-input mb-4" type="password" placeholder="ACCESS KEY" onKeyPress={(e) => e.key === 'Enter' && handleLogin()} onChange={e => setCredentials({...credentials, password: e.target.value})} />
          </div>
          <button className="btn-cyber w-100" onClick={handleLogin}>AUTHENTICATE</button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-wrapper">
      <div className="grid-bg"></div>

      <header className="main-header">
        <div className="d-flex align-items-center gap-3">
          <Activity className={is112Active ? "text-danger anim-blink" : "text-success"} />
          <h4 className="m-0 fw-bold">SDAI {is112Active && <span className="text-danger fs-6 ms-3">!!! ALERTĂ 112 !!!</span>}</h4>
        </div>

        <div className="d-flex gap-3 align-items-center">
          <div className="d-flex align-items-center bg-dark p-1 border border-danger rounded shadow-sm">
            <span className="text-danger small fw-bold mx-2" style={{fontSize: '10px'}}>SIM GLOBAL:</span>
            <input 
              type="number" 
              className="cyber-input-sm text-center" 
              style={{ width: '50px', background: '#000', border: '1px solid #444', color: '#ff4444' }}
              value={globalSimValue}
              onChange={(e) => setGlobalSimValue(e.target.value)}
            />
            <button className="btn btn-danger btn-sm ms-2" style={{fontSize: '10px'}} onClick={handleGlobalSimulate}>
               PORNEȘTE
            </button>
            <button className="btn btn-outline-info btn-sm ms-1" onClick={handleFullReset} title="Reset General">
               <RefreshCcw size={12} />
            </button>
          </div>

          {view === 'map' ? (
            <button className={`btn btn-sm ${placementMode ? 'btn-danger' : 'btn-warning'}`} onClick={() => setPlacementMode(!placementMode)}>
              {placementMode ? "SALVEAZĂ" : "🏗️ ADMIN MAP"}
            </button>
          ) : (
            <button className="btn btn-outline-light btn-sm" onClick={() => { setView('map'); setSelectedZone(null); }}>
              <ChevronLeft size={16} /> HARTĂ
            </button>
          )}
          
          <button className="btn btn-danger btn-sm" onClick={() => setUser(null)}>
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main className="content-area p-4">
        <AnimatePresence mode="wait">
          {view === 'map' ? (
            <motion.div key="map-view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div 
                className={`blueprint ${placementMode ? 'edit-active' : ''}`}
                style={{ backgroundImage: "url('/harta.jpg')", position: 'relative' }}
                onClick={(e) => {
                  if(!placementMode) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setNewCoords({ 
                    x: ((e.clientX - rect.left) / rect.width) * 100, 
                    y: ((e.clientY - rect.top) / rect.height) * 100 
                  });
                  setShowAddZone(true);
                }}
              >
                {zones.map(zone => (
                  <motion.div
                    key={zone.id}
                    className={`zone-node ${zone.is_emergency ? 'emergency-blink' : ''}`}
                    drag={placementMode}
                    dragMomentum={false}
                    onDragEnd={async (e, info) => {
                      const rect = document.querySelector('.blueprint').getBoundingClientRect();
                      const nx = zone.pos_x + (info.offset.x / rect.width) * 100;
                      const ny = zone.pos_y + (info.offset.y / rect.height) * 100;
                      await axios.put(`${API_URL}/zones/${zone.id}/move`, { pos_x: nx, pos_y: ny });
                      fetchData();
                    }}
                    style={{ left: `${zone.pos_x}%`, top: `${zone.pos_y}%`, position: 'absolute' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!placementMode) {
                        setSelectedZone(zone);
                        setView('zone-detail');
                      }
                    }}
                  >
                    {placementMode && (
                      <div className="delete-zone-overlay" onClick={(e) => { e.stopPropagation(); deleteZone(zone.id); }}>
                        <X size={14} color="white" />
                      </div>
                    )}
                    <div className="node-core">
                      {zone.is_emergency ? <Flame size={18} fill="red" /> : <ShieldAlert size={18} />}
                    </div>
                    <div className="node-tag">{zone.name}</div>
                    <div className="node-pulse"></div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div key="detail-view" className="row detail-panel p-4" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <div className="col-lg-4">
                <div className="card-cyber p-4 mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <h3 className="text-white m-0">{selectedZone?.name}</h3>
                    <Trash2 className="text-danger cursor-pointer" size={20} onClick={() => deleteZone(selectedZone.id)} />
                  </div>
                  <div className="d-grid gap-2">
                    <button className="btn btn-outline-warning" onClick={() => axios.post(`${API_URL}/zones/${selectedZone.id}/shutdown`).then(fetchData)}>RESET ZONĂ</button>
                    <button className="btn btn-danger" onClick={() => axios.post(`${API_URL}/zones/${selectedZone.id}/panic`).then(fetchData)}>🚨 SIMULARE INCENDIU</button>
                  </div>
                </div>
                <div className="card-cyber p-4">
                  <h5 className="text-warning mb-3">ADĂUGARE DISPOZITIV</h5>
                  <select className="cyber-input mb-3" value={newDev.type} onChange={e => setNewDev({...newDev, type: e.target.value})}>
                    <option>Senzor Gaz</option>
                    <option>Senzor Temperatura</option>
                    <option>Detector Fum</option>
                    <option>Sprinkler</option>
                    <option>Ventilator</option>
                    <option>Unitate Curent</option> {/* REINTRODUS */}
                  </select>
                  <button className="btn-cyber w-100" onClick={handleAddDevice}>INSTALEAZĂ</button>
                </div>
                {/* ... Logs Section ... */}
              </div>

              <div className="col-lg-8">
                <div className="row">
                  {zoneDevices.map((dev) => (
                    <div className="col-md-6 mb-3" key={dev.id}>
                      <div className={`device-card ${dev.status === 'ALARMĂ' || dev.status === 'ACTIV' || dev.status === 'OFF' ? 'danger-pulse' : ''}`}>
                        <div className="d-flex justify-content-between">
                          <div>
                            <h5 className="m-0 text-white">{dev.type}</h5>
                            {dev.type.includes("Senzor") && <span className="text-warning small" style={{fontSize: '11px'}}>VALOARE: {dev.current_value}</span>}
                          </div>
                          {dev.type === 'Ventilator' && <Fan className={dev.status !== 'OFF' ? 'anim-spin text-info' : ''} />}
                          {dev.type === 'Sprinkler' && <Zap className={dev.status === 'ACTIV' ? 'text-primary' : 'text-muted'} />}
                          {dev.type === 'Unitate Curent' && (dev.status === 'OFF' ? <PowerOff className="text-danger" /> : <Power className="text-success" />)}
                        </div>
                        
                        {dev.type.includes("Senzor") || dev.type.includes("Detector") ? (
                          <div className="mt-3">
                            <div className="d-flex justify-content-between small text-muted">
                              <span>Simulare Nivel:</span>
                              <span className={dev.status === 'ALARMĂ' ? 'text-danger fw-bold' : 'text-success'}>{dev.status}</span>
                            </div>
                            <input type="range" className="form-range" min="0" max="100" value={dev.current_value} onChange={(e) => axios.post(`${API_URL}/devices/${dev.id}/update-value`, { value: e.target.value }).then(fetchData)} />
                          </div>
                        ) : (
                          <div className="mt-3 fs-4 text-cyan d-flex justify-content-between align-items-center">
                            <span>{dev.status}</span>
                            {dev.type === 'Unitate Curent' && <small className="fs-6 text-muted">{dev.status === 'OFF' ? 'CURENT OPRIT' : 'SISTEM ALIMENTAT'}</small>}
                          </div>
                        )}

                        <div className="mt-3 d-flex gap-2">
                           {dev.type.includes("Senzor") && (
                             <div className="flex-grow-1">
                               <small className="text-muted d-block" style={{fontSize: '9px'}}>PRAG ALERTĂ:</small>
                               <input type="number" className="cyber-input-sm w-100" defaultValue={dev.config_limit} onBlur={(e) => axios.put(`${API_URL}/devices/${dev.id}/config`, { config_limit: e.target.value }).then(fetchData)} />
                             </div>
                           )}
                           <button className={`btn btn-sm ${dev.status === 'OFF' ? 'btn-success' : 'btn-danger'} flex-grow-1 align-self-end`} 
                                   onClick={() => axios.post(`${API_URL}/devices/${dev.id}/toggle`, {status: dev.status === 'OFF' ? 'NORMAL' : 'OFF'}).then(fetchData)}>
                              {dev.status === 'OFF' ? 'PORNEȘTE' : 'OPREȘTE'}
                           </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modalul pentru zone rămâne același ... */}
        {showAddZone && (
          <div className="custom-modal-overlay">
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card-cyber p-4" style={{ width: '400px', border: '2px solid #ffc107', background: '#0a0a0a' }} onClick={(e) => e.stopPropagation()}>
              <h4 className="text-warning mb-4">NUME SECTOR NOU</h4>
              <input autoFocus className="cyber-input mb-4 w-100" placeholder="Introdu numele sectorului..." value={newZoneName} onChange={e => setNewZoneName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleSaveZone(); }} />
              <div className="d-flex gap-2">
                <button className="btn btn-success flex-grow-1" onClick={handleSaveZone}>CREEAZĂ</button>
                <button className="btn btn-dark" onClick={() => { setShowAddZone(false); setNewZoneName(""); }}>ANULEAZĂ</button>
              </div>
            </motion.div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;