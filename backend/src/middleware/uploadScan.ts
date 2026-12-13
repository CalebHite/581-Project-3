/*
 * Name:         uploadScan.ts
 * Description:  Multer setup for the web reconstruct route. Photos stay in
 *               memory so they can be written into the photogrammetry folder.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue and inline comments.
 * Preconditions:  The route uses field name "photos" and at most 48 files.
 * Postconditions: Each file is a Buffer on req.files. Nothing is written to disk here.
 * Errors:       Files over 8 MB, or too many files, become MulterError.
 *               errors.ts turns those into 413 or 400 JSON.
 */
import multer from 'multer';

const MAX_BYTES = 8 * 1024 * 1024;

// Block: memory storage avoids temp files; the scan service writes its own folder.
export const uploadScan = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 48 },
});
