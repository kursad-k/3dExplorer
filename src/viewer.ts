import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import '@babylonjs/loaders/OBJ';
import { FBXLoader } from 'babylonjs-fbx-loader';

export interface LoadResult {
  success: boolean;
  message?: string;
  metadata?: {
    meshes: number;
    materials: number;
    textures: number;
    fileName?: string;
    vertices: number;
    faces: number;
    uvMaps: number;
  };
}

export class Viewer {
  private engine: BABYLON.Engine | null = null;
  private scene: BABYLON.Scene | null = null;
  private camera: BABYLON.ArcRotateCamera | null = null;
  private light: BABYLON.HemisphericLight | null = null;
  private ground: BABYLON.AbstractMesh | null = null;
  private currentMeshes: BABYLON.AbstractMesh[] = [];
  private objectUrls: string[] = [];
  private fileMap: Map<string, File> = new Map();
  private modelSize: number = 1;
  private userSpeedMultiplier: number = 1;

  async initialize(options: { canvas: HTMLCanvasElement }): Promise<void> {
    BABYLON.SceneLoader.RegisterPlugin(new FBXLoader());
    console.log('FBX loader registered');
    
    this.engine = new BABYLON.Engine(options.canvas, true);
    this.scene = new BABYLON.Scene(this.engine);
    this.scene.clearColor = new BABYLON.Color4(0.1, 0.1, 0.1, 1);
    
    this.camera = new BABYLON.ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 2.5, 10, BABYLON.Vector3.Zero(), this.scene);
    this.camera.attachControl(options.canvas, true);
    this.camera.lowerRadiusLimit = 0.1;
    this.camera.wheelPrecision = 1;
    this.camera.wheelDeltaPercentage = 0.01;
    this.camera.minZ = 0.1;
    this.camera.panningSensibility = 50;
    this.camera.angularSensibilityX = 1000;
    this.camera.angularSensibilityY = 1000;
    
    this.camera.keysUp.push(87);    // W
    this.camera.keysDown.push(83);  // S
    this.camera.keysLeft.push(65);  // A
    this.camera.keysRight.push(68); // D
    this.camera.keysUp.push(38);    // Arrow Up
    this.camera.keysDown.push(40);  // Arrow Down
    this.camera.keysLeft.push(37);  // Arrow Left
    this.camera.keysRight.push(39); // Arrow Right
    
    this.light = new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0, 1, 0), this.scene);
    this.light.intensity = 1;
    
    this.ground = BABYLON.MeshBuilder.CreateGround("ground", { size: 20 }, this.scene);
    const groundMaterial = new BABYLON.StandardMaterial("groundMat", this.scene);
    groundMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
    this.ground.material = groundMaterial;
    this.ground.position.y = -0.01;
    
    this.engine.runRenderLoop(() => {
      this.scene?.render();
    });
    
    window.addEventListener('resize', () => {
      this.engine?.resize();
    });
  }

  async loadFiles(files: FileList | File[]): Promise<LoadResult> {
    if (!this.scene) {
      return { success: false, message: 'Viewer not initialized' };
    }

    const fileArray = Array.from(files);
    const modelFile = fileArray.find(f => this.isModelFile(f.name));
    
    if (!modelFile) {
      return { success: false, message: 'No supported model file found. Supported: .glb, .gltf, .obj, .fbx' };
    }

    const fileSize = modelFile.size / (1024 * 1024);
    if (fileSize > 200) {
      console.warn(`Large file detected: ${fileSize.toFixed(2)} MB`);
    }

    try {
      this.clearCurrentModel();
      this.fileMap.clear();
      
      fileArray.forEach(file => {
        this.fileMap.set(file.name.toLowerCase(), file);
      });
      
      this.setupTextureLoader();
      
      const url = URL.createObjectURL(modelFile);
      this.objectUrls.push(url);
      
      const ext = '.' + modelFile.name.split('.').pop();
      console.log('Loading model:', modelFile.name, 'extension:', ext, 'with', fileArray.length, 'files');
      
      const result = await BABYLON.SceneLoader.ImportMeshAsync("", url, "", this.scene, undefined, ext);
      
      console.log('Model loaded, meshes:', result.meshes.length);
      
      this.currentMeshes = result.meshes.filter(m => m.name !== 'ground' && m.name !== '__root__');
      
      if (this.currentMeshes.length > 0) {
        this.frameModel(this.currentMeshes);
      } else if (result.meshes.length > 0) {
        this.currentMeshes = result.meshes;
        this.frameModel(result.meshes);
      }
      
      const materials = this.scene.materials.filter(m => m.name !== 'groundMat').length;
      const textures = this.scene.textures.length;
      
      let totalVertices = 0;
      let totalFaces = 0;
      let uvMaps = 0;
      
      this.currentMeshes.forEach(mesh => {
        totalVertices += mesh.getTotalVertices();
        totalFaces += mesh.getTotalIndices() / 3;
        if (mesh.getVerticesData(BABYLON.VertexBuffer.UVKind)) uvMaps++;
      });
      
      return {
        success: true,
        metadata: {
          meshes: this.currentMeshes.length,
          materials,
          textures,
          fileName: modelFile.name,
          vertices: Math.floor(totalVertices),
          faces: Math.floor(totalFaces),
          uvMaps
        }
      };
    } catch (error) {
      console.error('Load error:', error);
      return { 
        success: false, 
        message: `Failed to load ${modelFile.name}. Try exporting as glTF/GLB.` 
      };
    }
  }

  setEnvironmentIntensity(intensity: number): void {
    if (this.light) {
      this.light.intensity = intensity;
    }
  }

  setCameraSpeed(multiplier: number): void {
    this.userSpeedMultiplier = multiplier;
    this.updateCameraSensitivity();
  }

  private updateCameraSensitivity(): void {
    if (!this.camera) return;
    
    const baseMultiplier = Math.max(this.modelSize / 10, 0.1);
    const finalMultiplier = baseMultiplier * this.userSpeedMultiplier;
    
    this.camera.panningSensibility = 1000 / finalMultiplier;
    this.camera.angularSensibilityX = 2000 / this.userSpeedMultiplier;
    this.camera.angularSensibilityY = 2000 / this.userSpeedMultiplier;
  }

  toggleGround(visible: boolean): void {
    if (this.ground) {
      this.ground.setEnabled(visible);
    }
  }

  resetCamera(): void {
    if (this.camera && this.currentMeshes.length > 0) {
      this.frameModel(this.currentMeshes);
    }
  }

  zoomIn(): void {
    if (this.camera) {
      this.camera.radius *= 0.9;
    }
  }

  zoomOut(): void {
    if (this.camera) {
      this.camera.radius *= 1.1;
    }
  }

  dispose(): void {
    this.clearCurrentModel();
    this.objectUrls.forEach(url => URL.revokeObjectURL(url));
    this.objectUrls = [];
    this.fileMap.clear();
    this.scene?.dispose();
    this.engine?.dispose();
  }

  private isModelFile(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    return ['glb', 'gltf', 'obj', 'fbx'].includes(ext || '');
  }

  private setupTextureLoader(): void {
    if (!this.scene) return;
    
    const originalLoad = BABYLON.Texture.prototype.loadTexture;
    const fileMap = this.fileMap;
    const objectUrls = this.objectUrls;
    
    BABYLON.Texture.prototype.loadTexture = function(this: BABYLON.Texture, ...args: any[]) {
      const url = this.url;
      if (url && !url.startsWith('blob:') && !url.startsWith('data:') && !url.startsWith('http')) {
        const filename = url.split('/').pop()?.split('\\').pop()?.toLowerCase();
        if (filename && fileMap.has(filename)) {
          const file = fileMap.get(filename);
          if (file) {
            const blobUrl = URL.createObjectURL(file);
            objectUrls.push(blobUrl);
            this.url = blobUrl;
            console.log('Mapped texture:', filename, 'to blob:', blobUrl);
          }
        }
      }
      return originalLoad.apply(this, args);
    };
  }

  private clearCurrentModel(): void {
    this.currentMeshes.forEach(mesh => {
      mesh.dispose();
    });
    this.currentMeshes = [];
  }

  private frameModel(meshes: BABYLON.AbstractMesh[]): void {
    if (!this.camera || meshes.length === 0) return;
    
    let min = new BABYLON.Vector3(Infinity, Infinity, Infinity);
    let max = new BABYLON.Vector3(-Infinity, -Infinity, -Infinity);
    
    meshes.forEach(mesh => {
      if (mesh.getTotalVertices() > 0) {
        const bounds = mesh.getBoundingInfo().boundingBox;
        min = BABYLON.Vector3.Minimize(min, bounds.minimumWorld);
        max = BABYLON.Vector3.Maximize(max, bounds.maximumWorld);
      }
    });
    
    const center = BABYLON.Vector3.Center(min, max);
    const size = max.subtract(min).length();
    
    if (size > 0) {
      this.modelSize = size;
      this.camera.setTarget(center);
      this.camera.radius = Math.max(size * 1.5, 1);
      this.updateCameraSensitivity();
    }
    
    console.log('Camera framed - center:', center, 'radius:', this.camera.radius, 'size:', size);
  }
}
