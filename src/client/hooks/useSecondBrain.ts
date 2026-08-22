import type { Note, Relation, AreaKey } from '@shared/types';
import { AREAS } from '@shared/types';

import { brainStore, configStore } from '../stores';

type BrainHandler = (state: { notes: Note[]; relations: Relation[] }) => void;

export function useSecondBrain() {
  const handlers = new Set<BrainHandler>();

  const notify = () => {
    const state = { notes: brainStore.getState().notes, relations: brainStore.getState().relations };
    handlers.forEach(h => h(state));
  };

  // Subscribe to store changes
  const unsubscribeStore = brainStore.subscribe(notify);

  const upsertNote = (area: AreaKey, title: string, body: string) => {
    const notes = brainStore.getState().notes;
    const existing = notes.find(n => n.title.toLowerCase() === title.toLowerCase());
    const now = Date.now();
    
    if (existing) {
      const updated = notes.map(n => 
        n.id === existing.id ? { ...n, area, title, body, updatedAt: now } : n
      );
      brainStore.setState({ notes: updated });
    } else {
      const newNote: Note = {
        id: `n${now}`,
        area,
        title,
        body,
        createdAt: now,
        updatedAt: now
      };
      brainStore.setState({ notes: [...notes, newNote] });
    }
  };

  const deleteNote = (id: string) => {
    const state = brainStore.getState();
    brainStore.setState({
      notes: state.notes.filter(n => n.id !== id),
      relations: state.relations.filter(r => r.source !== id && r.target !== id)
    });
  };

  const addRelation = (source: string, target: string) => {
    const relations = brainStore.getState().relations;
    const exists = relations.some(r => 
      (r.source === source && r.target === target) || 
      (r.source === target && r.target === source)
    );
    if (!exists) {
      brainStore.setState({ relations: [...relations, { source, target }] });
    }
  };

  const removeRelation = (source: string, target: string) => {
    const relations = brainStore.getState().relations;
    brainStore.setState({ relations: relations.filter(r => 
      !(r.source === source && r.target === target) &&
      !(r.source === target && r.target === source)
    )});
  };

  const getNotesByArea = (area: AreaKey) => {
    return brainStore.getState().notes.filter(n => n.area === area);
  };

  const getNote = (id: string) => {
    return brainStore.getState().notes.find(n => n.id === id);
  };

  const getConnections = (id: string) => {
    return brainStore.getState().relations.filter(r => r.source === id || r.target === id);
  };

  const getAreas = () => {
    const notes = brainStore.getState().notes;
    return Object.entries(AREAS).map(([key, config]) => ({
      key: key as AreaKey,
      ...config,
      count: notes.filter(n => n.area === key).length
    }));
  };

  const exportData = () => {
    return JSON.stringify({
      notes: brainStore.getState().notes,
      relations: brainStore.getState().relations,
      config: configStore.getState(),
      timestamp: Date.now()
    }, null, 2);
  };

  const importData = (json: string) => {
    try {
      const data = JSON.parse(json);
      if (data.notes) brainStore.setState({ notes: data.notes });
      if (data.relations) brainStore.setState({ relations: data.relations });
      if (data.config) configStore.setState(data.config);
      return true;
    } catch {
      return false;
    }
  };

  const subscribe = (handler: BrainHandler) => {
    handlers.add(handler);
    return () => { handlers.delete(handler); };
  };

  return {
    get notes() { return brainStore.getState().notes; },
    get relations() { return brainStore.getState().relations; },
    upsertNote,
    deleteNote,
    addRelation,
    removeRelation,
    getNotesByArea,
    getNote,
    getConnections,
    getAreas,
    exportData,
    importData,
    subscribe,
    destroy: () => unsubscribeStore()
  };
}