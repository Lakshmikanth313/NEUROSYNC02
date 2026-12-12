import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Play, Pause, RotateCcw, Eye, Sparkles, Activity, Layers } from 'lucide-react';

interface DigitalTwinCanvasProps {
  motorFunctionScore: number;
  cognitiveScore: number;
  neuroplasticityIndex: number;
  affectedRegions: string[];
}

export const DigitalTwinCanvas: React.FC<DigitalTwinCanvasProps> = ({
  motorFunctionScore,
  cognitiveScore,
  neuroplasticityIndex,
  affectedRegions
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedRegion, setSelectedRegion] = useState<string>('Motor Cortex');
  const [isRotating, setIsRotating] = useState<boolean>(true);
  const [showSignalWaves, setShowSignalWaves] = useState<boolean>(true);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const brainMeshRef = useRef<THREE.Group | null>(null);
  const particleSystemRef = useRef<THREE.Points | null>(null);
  const pulsesRef = useRef<THREE.Mesh[]>([]);

  useEffect(() => {
    if (!mountRef.current) return;
    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 2, 14);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);

    // Group for Brain Model
    const brainGroup = new THREE.Group();
    brainGroup.rotation.y = Math.PI * 0.2;
    scene.add(brainGroup);
    brainMeshRef.current = brainGroup;

    // Build Procedural Holographic 3D Brain Mesh (Left & Right Hemispheres)
    const hemisphereGeometry = new THREE.SphereGeometry(3.5, 32, 32);
    // Deform geometry to resemble brain structure
    const pos = hemisphereGeometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      // Create brain lobes folds effect using sine/cosine displacement
      const bump = Math.sin(x * 3.5) * Math.cos(y * 3.5) * Math.sin(z * 3.5) * 0.28;
      // Flatten central fissure (hemisphere split)
      const gap = Math.abs(x) < 0.2 ? -0.3 : 0;
      pos.setXYZ(i, x * 1.15 + (x > 0 ? 0.2 : -0.2), y * 0.85 + bump, z * 1.1 + bump + gap);
    }
    hemisphereGeometry.computeVertexNormals();

    // Wireframe Material
    const wireframeMat = new THREE.MeshBasicMaterial({
      color: 0x00f2fe,
      wireframe: true,
      transparent: true,
      opacity: 0.18
    });
    const brainWireframe = new THREE.Mesh(hemisphereGeometry, wireframeMat);
    brainGroup.add(brainWireframe);

    // Glowing Inner Core Mesh
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x7f00ff,
      transparent: true,
      opacity: 0.25,
      wireframe: false
    });
    const brainCore = new THREE.Mesh(hemisphereGeometry, coreMat);
    brainCore.scale.set(0.92, 0.92, 0.92);
    brainGroup.add(brainCore);

    // Neural Synapse Node Particles
    const particleCount = 750;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    const particleColors = new Float32Array(particleCount * 3);

    const cyanColor = new THREE.Color(0x00f2fe);
    const purpleColor = new THREE.Color(0x7f00ff);
    const emeraldColor = new THREE.Color(0x00e676);

    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = 2.8 + Math.random() * 0.8;

      const px = r * Math.sin(phi) * Math.cos(theta) * 1.25;
      const py = r * Math.sin(phi) * Math.sin(theta) * 0.9;
      const pz = r * Math.cos(phi) * 1.15;

      particlePositions[i * 3] = px;
      particlePositions[i * 3 + 1] = py;
      particlePositions[i * 3 + 2] = pz;

      // Color variation based on region
      let c = cyanColor;
      if (px > 0 && py > 0) c = emeraldColor; // Motor Cortex region
      else if (py < -0.5) c = purpleColor;

      particleColors[i * 3] = c.r;
      particleColors[i * 3 + 1] = c.g;
      particleColors[i * 3 + 2] = c.b;
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending
    });

    const particles = new THREE.Points(particleGeo, particleMat);
    brainGroup.add(particles);
    particleSystemRef.current = particles;

    // Glowing Corticospinal Signal Pulses
    const pulseArray: THREE.Mesh[] = [];
    for (let p = 0; p < 8; p++) {
      const pulseGeo = new THREE.SphereGeometry(0.12, 16, 16);
      const pulseMat = new THREE.MeshBasicMaterial({
        color: 0x00f2fe,
        transparent: true,
        opacity: 0.9
      });
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      brainGroup.add(pulse);
      pulseArray.push(pulse);
    }
    pulsesRef.current = pulseArray;

    // Ambient & Directional Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0x00f2fe, 1.2);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);

    // Animation Loop
    let animationFrameId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      if (brainGroup && isRotating) {
        brainGroup.rotation.y = elapsedTime * 0.3;
      }

      // Pulse neural activity
      if (particleSystemRef.current) {
        particleSystemRef.current.rotation.y = -elapsedTime * 0.15;
      }

      // Move signal pulses along neural pathways
      pulsesRef.current.forEach((pulse, idx) => {
        const speed = 1.5 + idx * 0.4;
        const progress = (elapsedTime * speed + idx * 0.8) % (Math.PI * 2);
        pulse.position.x = Math.sin(progress) * 2.5;
        pulse.position.y = Math.cos(progress * 1.5) * 1.8;
        pulse.position.z = Math.sin(progress * 2) * 2.2;
      });

      renderer.render(scene, camera);
    };

    animate();

    // Handle Resize
    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [isRotating]);

  return (
    <div className="relative w-full h-[520px] glass-card overflow-hidden flex flex-col justify-between p-5 border border-cyan-500/20">
      {/* Top Controls Overlay */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="pulse-dot" />
            <h3 className="font-extrabold text-lg text-white font-sans flex items-center gap-2">
              DIGITAL TWIN 3D BRAIN MAP
            </h3>
            <span className="badge-cyan text-[10px]">Illustrative visualization</span>
          </div>
          <p className="text-xs text-slate-400">
            This illustration is not based on brain imaging or measured neural activity.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800 backdrop-blur-md">
          <button
            onClick={() => setIsRotating(!isRotating)}
            className="p-2 rounded-lg text-xs font-bold bg-slate-800 text-cyan-400 hover:bg-slate-700 transition flex items-center gap-1.5"
            title={isRotating ? 'Pause Rotation' : 'Auto Rotate'}
          >
            {isRotating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isRotating ? 'Pause' : 'Rotate'}</span>
          </button>

          <button
            onClick={() => setShowSignalWaves(!showSignalWaves)}
            className={`p-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              showSignalWaves ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'bg-slate-800 text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Synapses</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Interactive Region Badges Overlay */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-xl">
        {[
          { name: 'Motor Cortex', score: motorFunctionScore, color: 'text-cyan-400', isAffected: true },
          { name: 'Cognitive Lobe', score: cognitiveScore, color: 'text-emerald-400', isAffected: false },
          { name: 'Cerebellum', score: 88.0, color: 'text-purple-400', isAffected: false },
          { name: 'Neuroplasticity Index', score: neuroplasticityIndex, color: 'text-amber-400', isAffected: false }
        ].map((item) => (
          <button
            key={item.name}
            onClick={() => setSelectedRegion(item.name)}
            className={`p-2.5 rounded-xl text-left border transition-all duration-200 ${
              selectedRegion === item.name
                ? 'bg-slate-900/90 border-cyan-400 shadow-lg shadow-cyan-500/10'
                : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-900/80'
            }`}
          >
            <div className="flex justify-between items-center text-[10px] text-slate-400 mb-0.5">
              <span>{item.name}</span>
              {item.isAffected && <span className="badge-rose text-[8px] px-1 py-0">Affected</span>}
            </div>
            <div className={`font-mono font-extrabold text-sm ${item.color}`}>
              {item.score}%
            </div>
          </button>
        ))}
      </div>

      {/* Bottom Floating Stats Panel */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-3 rounded-xl bg-slate-950/80 border border-slate-800 backdrop-blur-md text-xs">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
            <div>
              <span className="text-slate-400 block text-[10px]">Signal Freq</span>
              <span className="font-mono font-bold text-slate-200">1.45 GHz</span>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          <div>
            <span className="text-slate-400 block text-[10px]">Active Synaptic Flow</span>
            <span className="font-mono font-bold text-emerald-400">92.4% Efficiency</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-[11px]">Primary Target Focus:</span>
          <span className="font-bold text-cyan-300 font-mono">Middle Cerebral Artery (MCA) Territory</span>
        </div>
      </div>
    </div>
  );
};
