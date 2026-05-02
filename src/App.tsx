import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { Sky, Environment, useGLTF, OrbitControls, TransformControls, useAnimations, Html } from "@react-three/drei";
import { Viverse, SimpleCharacter, BvhPhysicsBody } from "@react-three/viverse";
import React, { useState, useEffect, Suspense, useRef, useCallback, useMemo } from "react";
import { Loader2, Zap, Shield, Upload, Download, Trash2, Box, Target, Undo, Redo, Copy, FilePlus, Grid, User } from "lucide-react";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

// Simple Error Boundary for individual models
class ModelErrorBoundary extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }, { hasError: boolean; error: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  componentDidCatch(error: any, errorInfo: any) {
    console.error("Model Load Error Details:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

// Consolidated Model Component with Physics, Animations, and Interaction Modes
function ModelLoader({ 
  url, 
  data, 
  isSelected, 
  onSelect, 
  isBuilderMode,
  characterPos,
  onLoadLevel
}: { 
  url: string; 
  data: any;
  isSelected: boolean; 
  onSelect: () => void;
  isBuilderMode: boolean;
  characterPos?: THREE.Vector3;
  onLoadLevel: (url: string) => void;
}) {
  // Prevent loading if URL is empty or invalid
  if (!url) return null;

  return (
    <ModelErrorBoundary fallback={
      <Html center>
        <div style={{ background: 'rgba(255,0,0,0.5)', padding: '5px', borderRadius: '4px', color: 'white', fontSize: '10px', whiteSpace: 'nowrap' }}>
          Model Load Error
        </div>
      </Html>
    }>
      <ModelContent 
        url={url} 
        data={data} 
        isSelected={isSelected} 
        onSelect={onSelect} 
        isBuilderMode={isBuilderMode} 
        characterPos={characterPos} 
        onLoadLevel={onLoadLevel} 
      />
    </ModelErrorBoundary>
  );
}

function ModelContent({ 
  url, 
  data, 
  onSelect, 
  isBuilderMode,
  characterPos,
  onLoadLevel
}: any) {
  // Enhanced useGLTF with Draco/Meshopt support
  const { scene, animations } = useGLTF(url, 'https://www.gstatic.com/draco/versioned/decoders/1.5.5/') as any;
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene]);

  // Apply Base Color if defined
  useEffect(() => {
    if (data.color) {
      clone.traverse((child: any) => {
        if (child.isMesh) {
          child.material = child.material.clone();
          child.material.color.set(data.color);
        }
      });
    }
  }, [clone, data.color]);

  const { actions, names } = useAnimations(animations, clone);
  const [showProximityUI, setShowProximityUI] = useState(false);

  // Handle Animations
  useEffect(() => {
    if (!isBuilderMode && data.animationEnabled && actions) {
      const firstAction = actions[names[0]];
      if (firstAction) {
        firstAction.reset().fadeIn(0.5).play();
      }
    } else {
      Object.values(actions).forEach((action: any) => action?.stop());
    }
  }, [isBuilderMode, data.animationEnabled, actions, names]);

  // Handle Proximity Trigger & Portal Logic
  useFrame(() => {
    if (isBuilderMode || !['PROXIMITY', 'PORTAL'].includes(data.interactionType) || !characterPos) {
      if (showProximityUI) setShowProximityUI(false);
      return;
    }
    
    const worldPos = new THREE.Vector3();
    clone.getWorldPosition(worldPos);
    const dist = characterPos.distanceTo(worldPos);
    
    const threshold = 5; 
    if (dist < threshold && !showProximityUI) {
      setShowProximityUI(true);
      // Auto-trigger portal if it's a level change
      if (data.interactionType === 'PORTAL' && data.linkUrl) {
        onLoadLevel(data.linkUrl);
      }
    }
    if (dist >= threshold && showProximityUI) setShowProximityUI(false);
  });

  const handleClick = (e: any) => {
    if (isBuilderMode) {
      e.stopPropagation();
      onSelect();
    } else if (data.interactionType === 'CLICK' && data.linkUrl) {
      window.open(data.linkUrl, '_blank');
    }
  };

  return (
    <group onClick={handleClick}>
      <BvhPhysicsBody kinematic={true}>
        <primitive object={clone} />
      </BvhPhysicsBody>

      {/* Interaction Mode: Hotspot */}
      {!isBuilderMode && data.interactionType === 'HOTSPOT' && (
        <Html position={[0, 2.5, 0]} center>
          <div className="hotspot-tag" onClick={() => data.linkUrl && window.open(data.linkUrl, '_blank')}>
            <Zap size={14} />
            <span>Visit Link</span>
          </div>
        </Html>
      )}

      {/* Interaction Mode: Proximity */}
      {!isBuilderMode && data.interactionType === 'PROXIMITY' && showProximityUI && (
        <Html position={[0, 3, 0]} center>
          <div className="proximity-popup">
            <p>Interactive Area</p>
            <button onClick={() => data.linkUrl && window.open(data.linkUrl, '_blank')}>
              Open URL
            </button>
          </div>
        </Html>
      )}

      {/* Portal UI */}
      {!isBuilderMode && data.interactionType === 'PORTAL' && showProximityUI && (
        <Html position={[0, 3, 0]} center>
          <div className="proximity-popup" style={{ borderColor: '#FF0080' }}>
            <p style={{ color: '#FF0080' }}>Portal to Level</p>
            <span style={{ fontSize: '10px' }}>Teleporting...</span>
          </div>
        </Html>
      )}
    </group>
  );
}

// UI HUD (Now HTML overlay)
function UI({ 
  onImport, 
  onExport, 
  transformMode, 
  setTransformMode,
  selectedId,
  onDelete,
  onFocus,
  onUpdateModel,
  selectedModelData,
  isBuilderMode,
  setIsBuilderMode,
  onSaveLevel,
  onLoadLevelFile,
  onUndo,
  onRedo,
  onDuplicate,
  onNewScene,
  showGrid,
  onToggleGrid,
  showCharacter,
  onToggleCharacter
}: any) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const levelInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) onImport(e.target.files[0]);
  };

  const handleLevelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) onLoadLevelFile(e.target.files[0]);
  };

  return (
    <>
      {/* Top Navigation Bar */}
      <div className={isBuilderMode ? "top-nav" : ""} style={{ 
        position: 'absolute',
        top: '16px',
        right: '16px',
        left: isBuilderMode ? '16px' : 'auto',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: isBuilderMode ? 'space-between' : 'flex-end',
        pointerEvents: 'auto',
      }}>
        {isBuilderMode && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <span className="hud-title">XOCO STUDIO</span>
            </div>

            <div className="hud-stats">
              <ActionButton 
                icon={showGrid ? <Grid size={18} /> : <Grid size={18} opacity={0.3} />} 
                label="Rejilla"
                active={showGrid}
                onClick={onToggleGrid} 
              />
              <ActionButton 
                icon={showCharacter ? <User size={18} /> : <User size={18} opacity={0.3} />} 
                label="Avatar"
                active={showCharacter}
                onClick={onToggleCharacter} 
              />
              <div className="divider-h" />
              <Stat 
                icon={<Zap size={16} color="#FFD700" />} 
                label="MODE" 
                value="Builder" 
                color="#FFD700" 
              />
              <Stat 
                icon={<Shield size={16} color="#00E5FF" />} 
                label="STATUS" 
                value="Online" 
                color="#00E5FF" 
              />
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <ActionButton 
            icon={<Box size={18} />} 
            label="CONSTRUCTOR"
            active={isBuilderMode} 
            onClick={() => setIsBuilderMode(true)} 
          />
          {isBuilderMode && (
            <ActionButton 
              icon={<Zap size={18} />} 
              label="REPRODUCIR"
              active={false} 
              onClick={() => setIsBuilderMode(false)} 
            />
          )}
        </div>
      </div>

      {/* Left Sidebar Actions */}
      {isBuilderMode && (
        <div className="sidebar-left">
          <input type="file" ref={levelInputRef} style={{ display: 'none' }} accept=".json" onChange={handleLevelChange} />
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".glb,.gltf" onChange={handleFileChange} />
          
          <ActionButton icon={<Download size={20} />} label="Guardar Escena" onClick={onSaveLevel} />
          <ActionButton icon={<Upload size={20} />} label="Cargar Escena" onClick={() => levelInputRef.current?.click()} />
          <div style={{ display: 'flex', gap: '4px' }}>
              <ActionButton 
                icon={<Undo size={14} />} 
                label="Deshacer"
                onClick={onUndo} 
              />
              <ActionButton 
                icon={<Redo size={14} />} 
                label="Rehacer"
                onClick={onRedo} 
              />
          </div>
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '5px 0' }} />
          <ActionButton icon={<FilePlus size={20} />} label="Nueva Escena" onClick={onNewScene} />
          <ActionButton icon={<Upload size={20} />} label="Importar GLB" onClick={() => fileInputRef.current?.click()} />
          <ActionButton icon={<Download size={20} />} label="Exportar GLTF" onClick={onExport} />
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '5px 0' }} />
          <ActionButton icon={<Box size={20} />} label="Mover" active={transformMode === 'translate'} onClick={() => setTransformMode('translate')} />
          <ActionButton icon={<Loader2 size={20} />} label="Rotar" active={transformMode === 'rotate'} onClick={() => setTransformMode('rotate')} />
          <ActionButton icon={<Zap size={20} />} label="Escalar" active={transformMode === 'scale'} onClick={() => setTransformMode('scale')} />
          {selectedId && (
            <>
              <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '5px 0' }} />
              <ActionButton icon={<Copy size={20} />} label="Duplicar" onClick={onDuplicate} />
              <ActionButton icon={<Target size={20} />} label="Enfocar" onClick={onFocus} />
              <ActionButton icon={<Trash2 size={20} />} label="Borrar" onClick={onDelete} />
            </>
          )}
        </div>
      )}

      {/* Right Sidebar Properties */}
      {isBuilderMode && selectedId && (
        <div className="sidebar-right">
          <div className="hud-properties">
            <span className="prop-title">Object Settings</span>
            
            <div className="prop-group">
              <label className="prop-label">
                <input 
                  type="checkbox" 
                  checked={selectedModelData?.animationEnabled || false}
                  onChange={(e) => onUpdateModel({ animationEnabled: e.target.checked })}
                />
                <span style={{ marginLeft: '8px' }}>Auto-play Animation</span>
              </label>
            </div>

            <div className="prop-input-group">
              <span className="prop-title">Asset Source</span>
              <input 
                type="text" 
                className="prop-input"
                placeholder="assets/models/file.glb"
                value={selectedModelData?.url || ''}
                onChange={(e) => onUpdateModel({ url: e.target.value })}
              />
            </div>

            <div className="prop-input-group">
              <span className="prop-title">Interaction Type</span>
              <select 
                className="prop-input"
                value={selectedModelData?.interactionType || 'NONE'}
                onChange={(e) => onUpdateModel({ interactionType: e.target.value })}
              >
                <option value="NONE">None</option>
                <option value="CLICK">Direct Click</option>
                <option value="HOTSPOT">Visual Hotspot</option>
                <option value="PROXIMITY">Proximity Trigger</option>
                <option value="PORTAL">Level Portal (JSON)</option>
              </select>
            </div>

            <div className="prop-input-group">
              <span className="prop-title">Action URL</span>
              <input 
                type="text" 
                className="prop-input"
                value={selectedModelData?.linkUrl || ''}
                onChange={(e) => onUpdateModel({ linkUrl: e.target.value })}
              />
            </div>

            <div className="prop-input-group">
              <span className="prop-title">Base Color</span>
              <input 
                type="color" 
                className="prop-input"
                value={selectedModelData?.color || '#ffffff'}
                onChange={(e) => onUpdateModel({ color: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ icon, label, value, color }: { icon: any; label: string; value: string; color: string }) {
  return (
    <div className="stat-item">
      <div className="stat-label-container">
        {icon}
        <span className="stat-label">{label}</span>
      </div>
      <span className="stat-value" style={{ color }}>{value}</span>
    </div>
  );
}

function ActionButton({ icon, label = "", active = false, onClick }: { icon: any; label?: string; active?: boolean; onClick?: () => void }) {
  return (
    <div 
      className={`action-btn ${active ? 'active' : ''}`} 
      onClick={onClick} 
      style={{ cursor: 'pointer' }}
      data-label={label}
    >
      <span className="btn-icon">{icon}</span>
    </div>
  );
}

export default function App() {
  const [isBuilderMode, setIsBuilderMode] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showCharacter, setShowCharacter] = useState(true);
  const [customModels, setCustomModels] = useState<any[]>([]);
  const [history, setHistory] = useState<any[][]>([]);
  const [redoStack, setRedoStack] = useState<any[][]>([]);

  const pushToHistory = useCallback(() => {
    setHistory(prev => [...prev, customModels]);
    setRedoStack([]);
  }, [customModels]);

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack(rs => [customModels, ...rs]);
    setHistory(h => h.slice(0, -1));
    setCustomModels(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setHistory(h => [...h, customModels]);
    setRedoStack(rs => rs.slice(1));
    setCustomModels(next);
  };

  const updateModels = (newModels: any[]) => {
    pushToHistory();
    setCustomModels(newModels);
  };

  const [characterRef, setCharacterRef] = useState<THREE.Object3D | null>(null);
  const characterPos = useRef(new THREE.Vector3());
  const keysDown = useRef<Set<string>>(new Set());

  useEffect(() => {
    const handleDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      keysDown.current.add(e.key.toLowerCase());
    };
    const handleUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.key.toLowerCase());
    };
    
    window.addEventListener('keydown', handleDown, true);
    window.addEventListener('keyup', handleUp, true);
    return () => {
      window.removeEventListener('keydown', handleDown, true);
      window.removeEventListener('keyup', handleUp, true);
    };
  }, []);

  // Load/Save Persistence
  useEffect(() => {
    const loadDefault = async () => {
      const saved = localStorage.getItem('viverse_level_state');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const validModels = parsed.map((m: any) => ({
            ...m,
            url: m.url.startsWith('blob:') ? '' : m.url
          }));
          if (validModels.length > 0) {
            setCustomModels(validModels);
            return;
          }
        } catch (e) {
          console.error("Failed to load saved level", e);
        }
      }

      // If no saved state or empty, load the base template
      try {
        const response = await fetch('./base_template.json');
        if (response.ok) {
          const json = await response.json();
          setCustomModels(json);
        }
      } catch (err) {
        console.warn("Could not load base_template.json", err);
      }
    };

    loadDefault();
  }, []);

  useEffect(() => {
    if (customModels.length > 0) {
      localStorage.setItem('viverse_level_state', JSON.stringify(customModels));
    }
  }, [customModels]);

  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleSaveLevel = () => {
    const data = JSON.stringify(customModels, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viverse_level.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadLevelFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        updateModels(json);
        setSelectedId(null);
      } catch (err) {
        alert("Error loading level file: " + err);
      }
    };
    reader.readAsText(file);
  };

  const handlePortalLoad = async (jsonPath: string) => {
    try {
      const response = await fetch(jsonPath);
      const json = await response.json();
      updateModels(json);
      setSelectedId(null);
    } catch (err) {
      console.error("Portal failed to load level:", err);
    }
  };

  const [transformMode, setTransformMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [selectedObject, setSelectedObject] = useState<THREE.Object3D | null>(null);
  const sceneRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<any>(null);

  const handleImport = (file: File) => {
    const url = URL.createObjectURL(file);
    const id = Math.random().toString(36).substr(2, 9);
    const newModels = [...customModels, { 
      id, 
      url, 
      pos: [0, 0, 0], 
      rot: [0, 0, 0], 
      scl: [1, 1, 1],
      animationEnabled: true,
      interactionType: 'NONE',
      linkUrl: ''
    }];
    updateModels(newModels);
    setSelectedId(id);
  };

  const handleNewScene = () => {
    if (window.confirm("¿Estás seguro de que quieres borrar todo el nivel actual?")) {
      updateModels([]);
      setSelectedId(null);
      setSelectedObject(null);
    }
  };

  const handleExport = () => {
    if (!sceneRef.current) return;
    const exporter = new GLTFExporter();
    exporter.parse(
      sceneRef.current,
      (gltf: any) => {
        const blob = new Blob([JSON.stringify(gltf)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `viverse_level_${Date.now()}.json`;
        link.click();
      },
      (error: any) => console.error("Export Error:", error),
      { binary: false }
    );
  };

  const handleDuplicate = () => {
    if (!selectedId) return;
    const model = customModels.find(m => m.id === selectedId);
    if (!model) return;

    const newId = Math.random().toString(36).substr(2, 9);
    const newModel = {
      ...model,
      id: newId,
      pos: [model.pos[0] + 1, model.pos[1], model.pos[2]] // Offset slightly
    };

    updateModels([...customModels, newModel]);
    setSelectedId(newId);
  };

  const handleDelete = () => {
    if (selectedId) {
      updateModels(customModels.filter(m => m.id !== selectedId));
      setSelectedId(null);
      setSelectedObject(null);
    }
  };

  const handleFocus = useCallback(() => {
    if (!selectedObject || !controlsRef.current) return;
    
    const box = new THREE.Box3().setFromObject(selectedObject);
    const center = new THREE.Vector3();
    box.getCenter(center);
    
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    
    // Move camera to a good viewing distance
    const distance = maxDim * 2;
    const direction = new THREE.Vector3().subVectors(controlsRef.current.object.position, center).normalize();
    
    controlsRef.current.target.copy(center);
    controlsRef.current.object.position.copy(center.clone().add(direction.multiplyScalar(distance)));
    controlsRef.current.update();
  }, [selectedObject]);

  const updateModelProps = (updates: any) => {
    if (!selectedId) return;
    updateModels(customModels.map(m => m.id === selectedId ? { ...m, ...updates } : m));
  };

  const updateModelTransform = () => {
    if (!selectedId || !selectedObject) return;
    const obj = selectedObject;
    setCustomModels(prev => prev.map(m => {
      if (m.id === selectedId) {
        return {
          ...m,
          pos: [obj.position.x, obj.position.y, obj.position.z],
          rot: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
          scl: [obj.scale.x, obj.scale.y, obj.scale.z]
        };
      }
      return m;
    }));
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case '1': setTransformMode('translate'); break;
        case '2': setTransformMode('rotate'); break;
        case '3': setTransformMode('scale'); break;
        case 'f': handleFocus(); break;
        case 'Delete':
        case 'Backspace':
          if (selectedId) handleDelete();
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId]);

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#050505", position: 'relative' }}>
      <UI 
        onImport={handleImport} 
        onExport={handleExport} 
        transformMode={transformMode}
        setTransformMode={setTransformMode}
        selectedId={selectedId}
        onDelete={handleDelete}
        onFocus={handleFocus}
        onUpdateModel={updateModelProps}
        selectedModelData={customModels.find(m => m.id === selectedId)}
        isBuilderMode={isBuilderMode}
        setIsBuilderMode={setIsBuilderMode}
        onSaveLevel={handleSaveLevel}
        onLoadLevelFile={handleLoadLevelFile}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        onDuplicate={handleDuplicate}
        onNewScene={handleNewScene}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showCharacter={showCharacter}
        onToggleCharacter={() => setShowCharacter(!showCharacter)}
      />

      <Canvas 
        shadows={{ type: THREE.PCFShadowMap }} 
        camera={{ position: [0, 5, 10], fov: 45, far: 2000 }}
      >
        <Suspense fallback={null}>
          <Sky sunPosition={[100, 10, 100]} />
          <Environment preset="city" />
          <directionalLight position={[5, 10, 5]} intensity={1} castShadow />
          <ambientLight intensity={0.4} />
          
          <Viverse>
            <SelectionSync 
              selectedId={selectedId} 
              sceneRef={sceneRef} 
              selectedObject={selectedObject} 
              setSelectedObject={setSelectedObject} 
              customModels={customModels}
              isBuilderMode={isBuilderMode}
              characterRef={characterRef}
              characterPos={characterPos}
            />
            <group 
              ref={sceneRef} 
              onClick={() => {
                if (isBuilderMode) {
                  setSelectedId(null);
                  setSelectedObject(null);
                }
              }}
            >
              {/* Custom Models */}

              {/* Custom Models */}
              {showGrid && <gridHelper args={[1000, 100, "#444444", "#222222"]} position={[0, 0.01, 0]} />}
              {customModels.map(model => (
                <group 
                  key={model.id}
                  name={model.id}
                  position={model.pos} 
                  rotation={model.rot}
                  scale={model.scl}
                >
                  <ModelLoader 
                    url={model.url} 
                    data={model} 
                    isBuilderMode={isBuilderMode}
                    isSelected={selectedId === model.id}
                    characterPos={characterPos.current}
                    onLoadLevel={handlePortalLoad}
                    onSelect={() => {
                      setSelectedId(model.id);
                      const obj = sceneRef.current?.getObjectByName(model.id);
                      if (obj) setSelectedObject(obj);
                    }}
                  />
                </group>
              ))}

              {/* Single Transform Control for selected object - ONLY in Builder mode */}
              {isBuilderMode && selectedObject && (
                <TransformControls 
                  object={selectedObject} 
                  mode={transformMode} 
                  onMouseUp={updateModelTransform}
                  onObjectChange={() => {
                    if (selectedObject) selectedObject.updateMatrixWorld();
                  }}
                />
              )}
            </group>

            {/* Character - Always present for immersive testing */}
            {/* Character - Conditionally rendered */}
            {showCharacter && (
              <SimpleCharacter 
                ref={setCharacterRef}
                position={[0, 2, 0]} 
              />
            )}
          </Viverse>
        </Suspense>
        
        {/* OrbitControls and Keyboard Nav ONLY in Builder mode */}
        {isBuilderMode && (
          <>
            <OrbitControls 
              ref={controlsRef}
              makeDefault 
              enableDamping={true}
              dampingFactor={0.05}
              screenSpacePanning={true}
              minDistance={0.1}
              maxDistance={1500}
            />
            <KeyboardCamera 
              isEnabled={isBuilderMode} 
              keysDown={keysDown} 
              showCharacter={showCharacter}
            />
          </>
        )}
      </Canvas>
    </div>
  );
}


// Camera Keyboard Movement for Builder Mode
function KeyboardCamera({ isEnabled, keysDown, showCharacter }: { isEnabled: boolean, keysDown: React.MutableRefObject<Set<string>>, showCharacter: boolean }) {
  const { camera, controls } = useThree() as any;
  const isRightMouseDown = useRef(false);

  useEffect(() => {
    if (!isEnabled) return;
    
    const onMouseDown = (e: MouseEvent) => { if (e.button === 2) isRightMouseDown.current = true; };
    const onMouseUp = (e: MouseEvent) => { if (e.button === 2) isRightMouseDown.current = false; };
    const onMouseMove = (e: MouseEvent) => {
      if (isRightMouseDown.current && controls) {
        // First Person Look Logic
        const movementX = e.movementX || 0;
        const movementY = e.movementY || 0;
        
        const rotationSpeed = 0.002;
        
        // Rotate Camera
        const euler = new THREE.Euler(0, 0, 0, 'YXZ');
        euler.setFromQuaternion(camera.quaternion);
        euler.y -= movementX * rotationSpeed;
        euler.x -= movementY * rotationSpeed;
        euler.x = Math.max(-Math.PI/2, Math.min(Math.PI/2, euler.x));
        camera.quaternion.setFromEuler(euler);
        
        // Sync OrbitControls target
        const dist = controls.getDistance();
        const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        controls.target.copy(camera.position).addScaledVector(direction, dist);
        controls.update();
      }
    };

    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [isEnabled, controls, camera]);

  useFrame((_, delta) => {
    if (!isEnabled || !controls) return;
    
    const speed = 25 * delta;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    
    // In Flight Mode, we use the actual forward vector (3D)
    // In Walk Mode (if we wanted to keep it), we would nullify Y
    const moveForward = forward.clone().normalize();
    const right = new THREE.Vector3().crossVectors(camera.up, moveForward).negate().normalize();
    
    let moved = false;
    
    const up = keysDown.current.has('arrowup') || (!showCharacter && keysDown.current.has('w'));
    const down = keysDown.current.has('arrowdown') || (!showCharacter && keysDown.current.has('s'));
    const left = keysDown.current.has('arrowleft') || (!showCharacter && keysDown.current.has('a'));
    const rightKey = keysDown.current.has('arrowright') || (!showCharacter && keysDown.current.has('d'));

    if (up) {
      camera.position.addScaledVector(moveForward, speed);
      controls.target.addScaledVector(moveForward, speed);
      moved = true;
    }
    if (down) {
      camera.position.addScaledVector(moveForward, -speed);
      controls.target.addScaledVector(moveForward, -speed);
      moved = true;
    }
    if (left) {
      camera.position.addScaledVector(right, -speed);
      controls.target.addScaledVector(right, -speed);
      moved = true;
    }
    if (rightKey) {
      camera.position.addScaledVector(right, speed);
      controls.target.addScaledVector(right, speed);
      moved = true;
    }
    
    if (moved) {
      controls.update();
    }
  });

  return null;
}


// Effect to sync selected object after import or ID change and track character
function SelectionSync({ 
  selectedId, 
  sceneRef, 
  selectedObject, 
  setSelectedObject, 
  customModels,
  isBuilderMode,
  characterRef,
  characterPos
}: any) {
  useEffect(() => {
    if (selectedId && sceneRef.current) {
      const obj = sceneRef.current.getObjectByName(selectedId);
      if (obj && obj !== selectedObject) {
        setSelectedObject(obj);
      }
    } else if (!selectedId) {
      setSelectedObject(null);
    }
  }, [selectedId, sceneRef.current, customModels]);

  useFrame(() => {
    if (!isBuilderMode && characterRef) {
      characterRef.getWorldPosition(characterPos.current);
      // Optional: console.log("Character Pos:", characterPos.current);
    }
  });

  return null;
}

// Note: ModelLoader was moved to top and consolidated

