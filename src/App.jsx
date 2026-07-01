import { Suspense, useState, useRef, useEffect, useCallback } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, Html, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import muscleData from './penjelasan_otot.json';
import latihanData from './panduan_latihan.json';
import './index.css';

// penjelasan_otot.json is organized as { depan: {...}, belakang: {...} }
// 'depan' = front-facing muscles, 'belakang' = back-facing muscles
const muscleEntries = Object.entries(muscleData).flatMap(([section, muscles]) =>
  Object.entries(muscles).map(([name, description]) => ({
    name,
    description,
    section, // 'depan' | 'belakang'
  }))
);

// 3D marker positions on the model, keyed by "section|name" because a
// muscle like Deltoid exists on both the front and back view with a
// different anatomical position/depth on the mesh.
// Positive Z = anterior (front) side of the mesh, negative Z = posterior (back) side.
const markerPositions = {
  // ---- DEPAN (front) ----
  'depan|Frontalis':            [0.5, 7.8, 1.0],
  'depan|Temporalis':           [0.99, 7.5, 1.0],
  'depan|Masseter':              [-0.8, 5.9, 0.8],
  'depan|Sternocleidomastoid':  [-0.6, 4.75, 0.55],
  'depan|Deltoid':               [-3.1, 3, 0.9],
  'depan|Pectoralis Major':      [-1.5, 2.1, 0.95],
  'depan|Biceps Brachii':        [-3.2, 0, 0.9],
  'depan|Brachialis':            [-4, 0, 0.9],
  'depan|Brachioradialis':       [-4.3, -2, 0.7],
  'depan|Serratus Anterior':     [-1.6, 0.5, 0.75],
  'depan|Rectus Abdominis':      [-0.7, 0.1, 0.6],
  'depan|Linea Alba':            [-0.1, -3.2, 0.62],
  'depan|Iliopsoas':             [-1.3, -4.1, 0.5],
  'depan|Adductor Longus':       [-1, -4.6, 0.5],
  'depan|Adductor Magnus':       [-0.7, -5.5, 0.45],
  'depan|Sartorius':             [-1, -6.5, 0.5],
  'depan|Rectus Femoris':        [-1.9, -7.2, 0.5],
  'depan|Vastus Lateralis':      [-2.3, -8.3, 0.5],
  'depan|Vastus Medialis':       [-1, -9, 0.5],
  'depan|Peroneus Longus':       [-2.6, -12.3, 0.3],
  'depan|Tibialis Anterior':     [-2, -13.5, 0.4],

  // ---- BELAKANG (back) ----
  'belakang|Trapezius':          [-0.85, 3, -1],
  'belakang|Deltoid':            [-3.2, 2.8, -1.0],
  'belakang|Triceps Brachii':    [-3.58, 1, -2],
  'belakang|Latissimus Dorsi':   [-1.5, -0.5, -0.6],
  'belakang|Gluteus Medius':     [-1.8, -2.8, -0.8],
  'belakang|Gluteus Maximus':    [-1.3, -5.2, -0.9],
  'belakang|Biceps Femoris':     [-2, -7.3, -0.6],
  'belakang|Semitendinosus':     [-1, -7.6, -0.6],
  'belakang|Semimembranosus':    [-0.7, -8.3, -0.6],
  'belakang|Gastrocnemius':      [-2.3, -12.5, -1],
  'belakang|Achilles Tendon':    [-1.9, -14.8, -1.3],
};

// Label positions in screen-space percentages: { x: %, y: % }
// Side: 'left' = label on left side, 'right' = label on right side
// Separate layout per section since a different set of labels is shown per view.
const labelLayout = {
  // ---- DEPAN (front) ----
  'depan|Frontalis':            { x: 40, y: 27,  side: 'left' },
  'depan|Temporalis':           { x: 66, y: 27,  side: 'right' },
  'depan|Masseter':              { x: 34, y: 35,  side: 'left' },
  'depan|Sternocleidomastoid':  { x: 68, y: 35, side: 'right' },
  'depan|Deltoid':               { x: 20, y: 40, side: 'left' },
  'depan|Pectoralis Major':      { x: 66, y: 40, side: 'right' },
  'depan|Biceps Brachii':        { x: 74, y: 45, side: 'right' },
  'depan|Brachialis':            { x: 18, y: 48, side: 'left' },
  'depan|Serratus Anterior':     { x: 70, y: 50, side: 'right' },
  'depan|Brachioradialis':       { x: 16, y: 55, side: 'left' },
  'depan|Rectus Abdominis':      { x: 68, y: 55, side: 'right' },
  'depan|Linea Alba':            { x: 16, y: 60, side: 'left' },
  'depan|Iliopsoas':             { x: 72, y: 60, side: 'right' },
  'depan|Sartorius':             { x: 20, y: 71, side: 'left' },
  'depan|Adductor Longus':       { x: 70, y: 66, side: 'right' },
  'depan|Adductor Magnus':       { x: 18, y: 65, side: 'left' },
  'depan|Rectus Femoris':        { x: 68, y: 73, side: 'right' },
  'depan|Vastus Lateralis':      { x: 20, y: 80, side: 'left' },
  'depan|Vastus Medialis':       { x: 66, y: 80, side: 'right' },
  'depan|Tibialis Anterior':     { x: 20, y: 89, side: 'left' },
  'depan|Peroneus Longus':       { x: 66, y: 89, side: 'right' },

  // ---- BELAKANG (back) ----
  'belakang|Trapezius':          { x: 66, y: 23, side: 'right' },
  'belakang|Deltoid':            { x: 20, y: 27, side: 'left' },
  'belakang|Triceps Brachii':    { x: 70, y: 33, side: 'right' },
  'belakang|Latissimus Dorsi':   { x: 18, y: 36, side: 'left' },
  'belakang|Gluteus Medius':     { x: 66, y: 49, side: 'right' },
  'belakang|Gluteus Maximus':    { x: 20, y: 50, side: 'left' },
  'belakang|Biceps Femoris':     { x: 68, y: 62, side: 'right' },
  'belakang|Semitendinosus':     { x: 18, y: 66, side: 'left' },
  'belakang|Semimembranosus':    { x: 66, y: 75, side: 'right' },
  'belakang|Gastrocnemius':      { x: 20, y: 84, side: 'left' },
  'belakang|Achilles Tendon':    { x: 66, y: 88, side: 'right' },
};

const musclesWithPositions = muscleEntries.map((muscle) => {
  const key = `${muscle.section}|${muscle.name}`;
  return {
    ...muscle,
    key,
    position: markerPositions[key] ?? [0, 0, 0],
  };
});

function Loader() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="loader-box">{progress.toFixed(0)} % Loaded</div>
    </Html>
  );
}

function MuscleModel() {
  const { scene } = useGLTF('/model_otot.glb');
  return <primitive object={scene} scale={1000} position={[0, -1, 0]} />;
}

// Invisible dot at 3D marker position — provides screen coordinates via ref
function MarkerDot({ position, name, onProject }) {
  const ref = useRef();
  const { camera, size } = useThree();

  useFrame(() => {
    if (!ref.current) return;
    const vec = new THREE.Vector3(...position);
    vec.project(camera);
    const x = (vec.x * 0.5 + 0.5) * size.width;
    const y = (-(vec.y) * 0.5 + 0.5) * size.height;
    onProject(name, { x, y, visible: vec.z < 1 });
  });

  return <mesh ref={ref} position={position}><sphereGeometry args={[0.001]} /><meshBasicMaterial /></mesh>;
}

function CameraController({ viewMode }) {
  const { camera } = useThree();

  useEffect(() => {
    const targetZ = viewMode === 'back' ? -5 : 5;
    camera.position.set(0, 0, targetZ);
    camera.lookAt(0, 0, 0);
  }, [camera, viewMode]);

  return null;
}

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [selectedMuscle, setSelectedMuscle] = useState(null);
  const [projectedPositions, setProjectedPositions] = useState({});
  const containerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [activeCategory, setActiveCategory] = useState('all');
  const [expandedExercise, setExpandedExercise] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('front');

  const categories = latihanData.program_latihan.kategori_latihan;
  const searchQuery = searchTerm.trim().toLowerCase();

  const filteredCategories = categories.map((category) => ({
    ...category,
    daftar_gerakan: category.daftar_gerakan.filter((exercise) => {
      if (!searchQuery) return true;
      const text = `${exercise.nama} ${exercise.cara_melakukan || ''} ${exercise.prime_mover || ''} ${exercise.sinergis || ''} ${exercise.stabilizer || ''}`.toLowerCase();
      return text.includes(searchQuery);
    }),
  }));

  const visibleCategories = activeCategory === 'all'
    ? filteredCategories.filter((category) => category.daftar_gerakan.length > 0)
    : filteredCategories.filter((_, index) => index === activeCategory && filteredCategories[index]?.daftar_gerakan.length > 0);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    if (activePage !== 'home') {
      setSelectedMuscle(null);
      setExpandedExercise(null);
    }
  }, [activePage]);

  useEffect(() => {
    if (selectedMuscle && selectedMuscle.section !== (viewMode === 'back' ? 'belakang' : 'depan')) {
      setSelectedMuscle(null);
    }
  }, [selectedMuscle, viewMode]);

  const handleProject = useCallback((name, pos) => {
    setProjectedPositions((prev) => {
      if (prev[name]?.x === pos.x && prev[name]?.y === pos.y) return prev;
      return { ...prev, [name]: pos };
    });
  }, []);

  const { width: cw, height: ch } = containerSize;
  const latihan = latihanData.program_latihan;
  const activeSection = viewMode === 'back' ? 'belakang' : 'depan';
  const visibleMuscles = musclesWithPositions.filter((muscle) => muscle.section === activeSection);

  const getScheduleDetail = (plan) => {
    const normalizedPlan = plan.trim().toLowerCase();
    const matchedCategory = categories.find((category) => {
      const categoryName = category.kategori.trim().toLowerCase();
      return categoryName && normalizedPlan.includes(categoryName);
    });

    if (matchedCategory) {
      const names = matchedCategory.daftar_gerakan.map((exercise) => exercise.nama);
      return names.length > 0 ? names.join(', ') : plan;
    }

    return plan;
  };

  const renderLatihanPage = () => (
    <div className="latihan-page">
      <div className="page-header">
        <div>
          <p className="page-label">Halaman Latihan</p>
          <h1>Program Latihan Total Body</h1>
          <p className="page-description">Klik tanda + pada setiap gerakan untuk melihat detail latihan.</p>
        </div>
      </div>

      <div className="latihan-controls">
        <div className="category-pill-list">
          <button
            type="button"
            className={`category-pill ${activeCategory === 'all' ? 'active' : ''}`}
            onClick={() => {
              setActiveCategory('all');
              setExpandedExercise(null);
            }}
          >
            Semua
          </button>
          {categories.map((category, index) => (
            <button
              key={category.kategori}
              type="button"
              className={`category-pill ${activeCategory === index ? 'active' : ''}`}
              onClick={() => {
                setActiveCategory(index);
                setExpandedExercise(null);
              }}
            >
              {category.kategori}
            </button>
          ))}
        </div>

        <div className="search-row">
          
          <input
            id="exercise-search"
            type="search"
            className="search-input"
            placeholder="Cari latihan atau teknik..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="category-list">
        {visibleCategories.length === 0 && (
          <div className="empty-state">
            <p>Tidak ada gerakan yang cocok untuk kata kunci tersebut.</p>
            <p>Coba kata lain atau pilih kategori lain untuk melihat hasil.</p>
          </div>
        )}

        {visibleCategories.map((category, index) => (
          <div key={category.kategori} className="section-card">
            <div className="section-header">
              <div>
                <h2>{category.kategori}</h2>
                <p>{category.dosis_latihan}</p>
              </div>
              <span className="section-count">{category.daftar_gerakan.length} gerakan</span>
            </div>

            <div className="exercise-grid">
              {category.daftar_gerakan.map((exercise, exerciseIndex) => {
                const exerciseKey = `${category.kategori}-${exerciseIndex}`;
                const isOpen = expandedExercise === exerciseKey;

                return (
                  <div
                    key={exerciseKey}
                    className={`exercise-card ${isOpen ? 'open' : ''}`}
                    onClick={() => setExpandedExercise(isOpen ? null : exerciseKey)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        setExpandedExercise(isOpen ? null : exerciseKey);
                      }
                    }}
                  >
                    <div className="exercise-summary">
                      <div>
                        <p className="exercise-name">{exercise.nama}</p>
                        <p>{exercise.cara_melakukan}</p>
                      </div>
                      <div className="exercise-badge">{isOpen ? '−' : '+'}</div>
                    </div>

                    {isOpen && (
                      <div className="exercise-detail">
                        {exercise.prime_mover && <p><strong>Prime mover:</strong> {exercise.prime_mover}</p>}
                        {exercise.sinergis && <p><strong>Sinergis:</strong> {exercise.sinergis}</p>}
                        {exercise.stabilizer && <p><strong>Stabilizer:</strong> {exercise.stabilizer}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="schedule-footer">
        <p className="summary-title">Jadwal Mingguan</p>
        <div className="schedule-row">
          {Object.entries(latihan.jadwal_mingguan_sederhana).map(([day, plan]) => (
            <div key={day} className="schedule-item schedule-day-card">
              <p className="schedule-day">{day}</p>
              <div className="schedule-detail">{getScheduleDetail(plan)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-container" ref={containerRef}>
      <nav className="top-nav">
        <div className="nav-brand">
          <div className="nav-logo">MUSCLE ANATOMY</div>
          <span className="nav-note">Anatomi Otot dan Panduan Latihan</span>
        </div>

        <div className="nav-actions">
          <button
            type="button"
            className={`nav-link ${activePage === 'home' ? 'active' : ''}`}
            onClick={() => setActivePage('home')}
          >
            Beranda
          </button>
          <button
            type="button"
            className={`nav-link ${activePage === 'latihan' ? 'active' : ''}`}
            onClick={() => setActivePage('latihan')}
          >
            Latihan
          </button>
        </div>
      </nav>

      {activePage === 'latihan' ? (
        renderLatihanPage()
      ) : (
        <>
          <div className="ui-overlay">
            {/* <h1 className="ui-title">HUMAN MUSCLE ANATOMY</h1> */}
            <p className="ui-subtitle">Klik label untuk melihat penjelasan otot</p>
          </div>

          {selectedMuscle && (
            <div className="muscle-popup">
              <button
                type="button"
                className="muscle-popup-close"
                onClick={() => setSelectedMuscle(null)}
                aria-label="Tutup penjelasan"
              >
                ×
              </button>
              <h2>{selectedMuscle.name}</h2>
              <p>{selectedMuscle.description}</p>
            </div>
          )}

          {cw > 0 && (
            <svg
              className="anatomy-svg-overlay"
              width={cw}
              height={ch}
              style={{ position: 'absolute', inset: 0, zIndex: 5, pointerEvents: 'none' }}
            >
              <defs>
                <filter id="glow">
                  <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>
              {visibleMuscles.map((muscle) => {
                const proj = projectedPositions[muscle.key];
                const layout = labelLayout[muscle.key];
                if (!proj || !layout) return null;

                const labelX = (layout.x / 100) * cw;
                const labelY = (layout.y / 100) * ch;
                const isSelected = selectedMuscle?.key === muscle.key;
                const color = isSelected ? '#fb923c' : 'rgba(255,255,255,0.65)';

                const elbowX = labelX + (proj.x - labelX) * 0.6;
                const elbowY = labelY;

                return (
                  <g key={muscle.key}>
                    <polyline
                      points={`${labelX},${labelY} ${elbowX},${elbowY} ${proj.x},${proj.y}`}
                      fill="none"
                      stroke={color}
                      strokeWidth={isSelected ? 1.5 : 0.8}
                      filter={isSelected ? 'url(#glow)' : undefined}
                      opacity={0.85}
                    />
                    <circle
                      cx={proj.x}
                      cy={proj.y}
                      r={isSelected ? 4.5 : 3}
                      fill={isSelected ? '#fb923c' : '#ef4444'}
                      stroke="white"
                      strokeWidth={1}
                      filter={isSelected ? 'url(#glow)' : undefined}
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {cw > 0 && (
            <div className="anatomy-labels-overlay" style={{ position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none' }}>
              {visibleMuscles.map((muscle) => {
                const layout = labelLayout[muscle.key];
                if (!layout) return null;
                const isSelected = selectedMuscle?.key === muscle.key;
                const labelX = (layout.x / 100) * cw;
                const labelY = (layout.y / 100) * ch;

                return (
                  <button
                    key={muscle.key}
                    type="button"
                    className={`anatomy-label ${layout.side} ${isSelected ? 'active' : ''}`}
                    style={{
                      position: 'absolute',
                      left: labelX,
                      top: labelY,
                      transform: layout.side === 'left' ? 'translate(-100%, -50%)' : 'translate(0%, -50%)',
                      pointerEvents: 'auto',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMuscle(isSelected ? null : muscle);
                    }}
                  >
                    {muscle.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="view-toggle-bar">
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'front' ? 'active' : ''}`}
              onClick={() => setViewMode('front')}
            >
              Front
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'back' ? 'active' : ''}`}
              onClick={() => setViewMode('back')}
            >
              Rear
            </button>
          </div>

          <div className="canvas-container">
            <Canvas camera={{ position: [0, 0, 5], fov: 50 }} dpr={[1, 2]} gl={{ antialias: true }}>
              <color attach="background" args={['#101010']} />

              <ambientLight intensity={0.1} color="#ffffff" />
              <directionalLight position={[5, 10, 8]} intensity={0.1} castShadow />
              <directionalLight position={[-5, -2, -10]} intensity={1} color="#952222" />
              <Environment preset="warehouse" />

              <Suspense fallback={<Loader />}>
                <CameraController viewMode={viewMode} />
                <MuscleModel />
                {visibleMuscles.map((muscle) => (
                  <MarkerDot
                    key={muscle.key}
                    name={muscle.key}
                    position={muscle.position}
                    onProject={handleProject}
                  />
                ))}
              </Suspense>

              <OrbitControls autoRotate={false} enableRotate={false} enablePan={false} enableZoom={true} zoomSpeed={8} minDistance={30} maxDistance={100} />
            </Canvas>
          </div>
        </>
      )}
    </div>
  );
}

useGLTF.preload('/model_otot.glb');