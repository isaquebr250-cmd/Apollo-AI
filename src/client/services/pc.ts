import type { PCAction, PCActionResult } from '@shared/types';

import { api } from './api';

export const pcService = {
  async openApp(app: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'open', payload: { app } });
  },

  async execCommand(cmd: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'exec', payload: { cmd } });
  },

  async setVolume(dir: 'up' | 'down' | 'mute' | 'max'): Promise<PCActionResult> {
    return api.pcAction({ action: 'volume', payload: { dir } });
  },

  async setBrightness(level: number): Promise<PCActionResult> {
    return api.pcAction({ action: 'brightness', payload: { level } });
  },

  async screenshot(): Promise<PCActionResult & { image?: string }> {
    return api.pcAction({ action: 'screenshot', payload: {} });
  },

  async createFile(name: string, content: string, base?: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'file', payload: { type: 'write', name, content, base } });
  },

  async createFolder(name: string, base?: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'file', payload: { type: 'mkdir', name, base } });
  },

  async closeApp(name: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'close', payload: { name } });
  },

  async runPowerShell(cmd: string): Promise<PCActionResult> {
    return api.pcAction({ action: 'ps', payload: { cmd } });
  },

  async toggleWifi(on: boolean): Promise<PCActionResult> {
    return api.pcAction({ action: 'wifi', payload: { on } });
  },

  async getFrozenProcesses(): Promise<PCActionResult & { travados?: Array<{ nome: string; pid: number }> }> {
    return api.pcAction({ action: 'frozen', payload: {} });
  },

  async listDirectory(dir?: string): Promise<PCActionResult & { itens?: Array<{ nome: string; pasta: boolean }> }> {
    return api.pcAction({ action: 'list', payload: { dir } });
  },

  async findFiles(name: string, dir?: string): Promise<PCActionResult & { hits?: string[] }> {
    return api.pcAction({ action: 'find', payload: { name, dir } });
  },

  async findDuplicates(dir?: string): Promise<PCActionResult & { grupos?: string[][] }> {
    return api.pcAction({ action: 'dupes', payload: { dir } });
  },

  async organizeDownloads(dir?: string): Promise<PCActionResult & { movidos?: number; porCategoria?: Record<string, number> }> {
    return api.pcAction({ action: 'organize', payload: { dir } });
  },

  async backupDirectory(dir?: string): Promise<PCActionResult & { destino?: string }> {
    return api.pcAction({ action: 'backup', payload: { dir } });
  },

  async createPDF(title: string, text: string): Promise<PCActionResult & { path?: string }> {
    return api.pcAction({ action: 'pdf', payload: { title, text } });
  }
};