import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as notesRepo from '@/db/repositories/notes';
import { qk } from '@/services/query-client';
import type { Note, NoteInput } from '@/types/api';

export function useNotes(search?: string) {
  return useQuery({
    queryKey: qk.notes(search?.trim() ?? ''),
    queryFn: () => notesRepo.listNotes(search),
  });
}

export function useNote(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.note(id ?? 'new'),
    enabled: !!id,
    queryFn: () => notesRepo.getNote(id!),
    placeholderData: () => qc.getQueryData<Note[]>(qk.notes())?.find((n) => n.id === id),
  });
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: Partial<NoteInput> }) =>
      id
        ? notesRepo.updateNote(id, input)
        : notesRepo.createNote({
            title: input.title ?? '',
            body: input.body ?? '',
            checklist: input.checklist ?? [],
            pinned: input.pinned ?? false,
          }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notesAll }),
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notesRepo.deleteNote(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.note(id) });
      return qc.invalidateQueries({ queryKey: qk.notesAll });
    },
  });
}
