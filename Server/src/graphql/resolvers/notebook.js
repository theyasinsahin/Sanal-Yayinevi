import * as notebooks from '../../services/notebookService.js';

const pass = service => (_, args, context) => service(context, args);
const idOf = record => String(record._id);
export default {
  Query: { notebook: pass(notebooks.notebook), notebookCollections: pass(notebooks.notebookCollections) },
  Mutation: {
    saveNotebookEntry: pass(notebooks.saveNotebookEntry), removeNotebookEntry: pass(notebooks.removeNotebookEntry),
    saveNotebookCollection: pass(notebooks.saveNotebookCollection), deleteNotebookCollection: pass(notebooks.deleteNotebookCollection),
  },
  NotebookEntry: { id: idOf }, NotebookCollection: { id: idOf },
};
