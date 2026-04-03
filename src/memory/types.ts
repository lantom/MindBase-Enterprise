// Memory-specific internal types
export interface MemoryExtractionResult {
  shouldExtract: boolean
  content: string
  sector: 'semantic' | 'episodic'
}
