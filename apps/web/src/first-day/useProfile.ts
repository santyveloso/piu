import { useCallback, useEffect, useState } from 'react';
import { addHelpContact, deleteProfile, fetchProfile, patchProfile } from '../services/api';
import type { Draft, Profile } from './profile';

/** Lê, guarda e apaga as respostas da pessoa. `profile` fica `null` se a API não responder. */
export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    fetchProfile()
      .then(setProfile)
      .catch(() => {
        // Sem API a app abre na mesma, com a letra e a voz normais.
      })
      .finally(() => setIsLoaded(true));
  }, []);

  const saveAnswer = useCallback(async ({ newContact, ...answers }: Draft) => {
    setProfile(newContact ? await addHelpContact(newContact) : await patchProfile(answers));
  }, []);

  const giveConsent = useCallback(async () => setProfile(await patchProfile({ consent: true })), []);
  const finishFirstDay = useCallback(async () => setProfile(await patchProfile({ onboarded: true })), []);
  const forgetEverything = useCallback(async () => setProfile(await deleteProfile()), []);

  return { profile, isLoaded, saveAnswer, giveConsent, finishFirstDay, forgetEverything };
}

export type ProfileActions = ReturnType<typeof useProfile>;
