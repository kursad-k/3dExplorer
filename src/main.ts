import { Viewer } from './viewer.js';

class App {
  private viewer = new Viewer();
  private canvas!: HTMLCanvasElement;
  private dropZone!: HTMLElement;
  private fileInput!: HTMLInputElement;
  private info!: HTMLElement;
  private loading!: HTMLElement;

  async init() {
    this.canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
    this.dropZone = document.getElementById('dropZone') as HTMLElement;
    this.fileInput = document.getElementById('fileInput') as HTMLInputElement;
    this.info = document.getElementById('info') as HTMLElement;
    this.loading = document.getElementById('loading') as HTMLElement;

    await this.viewer.initialize({ canvas: this.canvas });
    this.setupEventListeners();
  }

  private setupEventListeners() {
    document.body.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropZone.classList.add('drag-over');
      this.dropZone.classList.remove('hidden');
    });

    document.body.addEventListener('dragleave', (e) => {
      if (e.target === document.body) {
        this.dropZone.classList.remove('drag-over');
      }
    });

    document.body.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.dropZone.classList.remove('drag-over');
      this.dropZone.classList.add('hidden');
      
      if (e.dataTransfer?.files) {
        await this.loadFiles(e.dataTransfer.files);
      }
    });

    this.fileInput.addEventListener('change', async (e) => {
      const target = e.target as HTMLInputElement;
      if (target.files) {
        await this.loadFiles(target.files);
        this.dropZone.classList.add('hidden');
      }
    });

    const resetBtn = document.getElementById('resetCamera');
    resetBtn?.addEventListener('click', () => this.viewer.resetCamera());

    const envSlider = document.getElementById('envIntensity') as HTMLInputElement;
    envSlider?.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      this.viewer.setEnvironmentIntensity(parseFloat(target.value));
    });

    const speedSlider = document.getElementById('cameraSpeed') as HTMLInputElement;
    speedSlider?.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      this.viewer.setCameraSpeed(parseFloat(target.value));
    });

    const groundToggle = document.getElementById('toggleGround') as HTMLInputElement;
    groundToggle?.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement;
      this.viewer.toggleGround(target.checked);
    });

    document.addEventListener('keydown', (e) => {
      switch (e.key.toLowerCase()) {
        case 'r':
        case 'f':
          this.viewer.resetCamera();
          break;
        case 'h':
          document.getElementById('controls')?.classList.toggle('hidden');
          break;
        case '=':
        case '+':
          this.viewer.zoomIn();
          break;
        case '-':
        case '_':
          this.viewer.zoomOut();
          break;
      }
    });
  }

  private async loadFiles(files: FileList) {
    console.log('Loading files:', files.length);
    this.loading.classList.remove('hidden');
    
    try {
      const result = await this.viewer.loadFiles(files);
      
      this.loading.classList.add('hidden');
      
      if (result.success && result.metadata) {
        console.log('Load successful:', result.metadata);
        this.info.innerHTML = `
          <strong>${result.metadata.fileName}</strong><br>
          Meshes: ${result.metadata.meshes}<br>
          Vertices: ${result.metadata.vertices?.toLocaleString()}<br>
          Faces: ${result.metadata.faces?.toLocaleString()}<br>
          Materials: ${result.metadata.materials}<br>
          Textures: ${result.metadata.textures}<br>
          UV Maps: ${result.metadata.uvMaps}
        `;
      } else {
        console.error('Load failed:', result.message);
        this.info.innerHTML = `<span style="color: #ff6b6b;">Error: ${result.message}</span>`;
      }
    } catch (error) {
      console.error('Exception during load:', error);
      this.loading.classList.add('hidden');
      this.info.innerHTML = `<span style="color: #ff6b6b;">Error: ${error}</span>`;
    }
  }
}

const app = new App();
app.init().catch(console.error);
