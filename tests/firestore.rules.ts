import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, deleteField, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;
const FID = 'fam1';
const CODE = 'ABC234';
const member = (uid: string) => ({ id: uid, name: uid, color: '#000', uid, quotas: { sport: 2, stretch: 1 } });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-regles',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families', FID), { name: 'F', joinCode: CODE, memberUids: ['papa'], members: { papa: member('papa') } });
    await setDoc(doc(db, 'families', FID, 'recipes', 'r1'), { name: 'Pâtes' });
    await setDoc(doc(db, 'invites', CODE), { familyId: FID });
    await setDoc(doc(db, 'config', 'acces'), { emails: ['papa@test.fr', 'maman@test.fr', 'intrus@test.fr'] });
  });
});

// Comptes Google : adresse vérifiée, de la forme <uid>@test.fr.
const as = (uid: string, token: Record<string, unknown> = {}) =>
  env.authenticatedContext(uid, { email: `${uid}@test.fr`, email_verified: true, ...token }).firestore();

describe('règles Firestore', () => {
  it('un membre lit et écrit les données de sa famille', async () => {
    const db = as('papa');
    await assertSucceeds(getDoc(doc(db, 'families', FID)));
    await assertSucceeds(getDocs(collection(db, 'families', FID, 'recipes')));
    await assertSucceeds(setDoc(doc(db, 'families', FID, 'shopping', 'lait--ml'), { name: 'Lait', refs: 1 }));
  });

  it('une personne extérieure ne voit et ne modifie rien', async () => {
    const db = as('intrus');
    await assertFails(getDoc(doc(db, 'families', FID)));
    await assertFails(getDocs(collection(db, 'families', FID, 'recipes')));
    await assertFails(setDoc(doc(db, 'families', FID, 'shopping', 'x'), { name: 'X' }));
    await assertFails(deleteDoc(doc(db, 'families', FID, 'recipes', 'r1')));
    await assertFails(updateDoc(doc(db, 'families', FID), { name: 'Piratée' }));
  });

  it('sans connexion, tout est refusé', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'families', FID)));
    await assertFails(getDoc(doc(db, 'invites', CODE)));
  });

  it('rejoindre exige le bon code et ne permet que de s’ajouter soi-même', async () => {
    const db = as('maman');
    const ref = doc(db, 'families', FID);
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: 'ZZZZZZ' }));
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman', 'copain'), 'members.maman': member('maman'), joinWith: CODE }));
    await assertFails(
      updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), 'members.papa': member('maman'), joinWith: CODE }),
    );
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: CODE, name: 'Autre' }));
    await assertSucceeds(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: CODE }));
    await assertSucceeds(getDocs(collection(db, 'families', FID, 'recipes')));
  });

  it('les codes se lisent un par un mais ne se listent pas', async () => {
    const db = as('maman');
    await assertSucceeds(getDoc(doc(db, 'invites', CODE)));
    await assertFails(getDocs(collection(db, 'invites')));
    await assertFails(setDoc(doc(db, 'invites', 'NEW234'), { familyId: FID }));
    await assertSucceeds(setDoc(doc(as('papa'), 'invites', 'NEW234'), { familyId: FID }));
  });

  it('on ne crée une famille qu’en s’y mettant seul', async () => {
    const db = as('maman');
    await assertSucceeds(setDoc(doc(db, 'families', 'fam2'), { name: 'M', joinCode: 'QQQ234', memberUids: ['maman'], members: {} }));
    await assertFails(setDoc(doc(db, 'families', 'fam3'), { name: 'M', joinCode: 'QQQ235', memberUids: ['maman', 'papa'], members: {} }));
  });

  it('chacun ne lit que son propre profil', async () => {
    await assertSucceeds(setDoc(doc(as('papa'), 'users', 'papa'), { familyId: FID }));
    await assertFails(getDoc(doc(as('maman'), 'users', 'papa')));
  });

  it('une adresse absente de la liste d’accès n’entre nulle part', async () => {
    const db = as('inconnu');
    await assertFails(getDoc(doc(db, 'users', 'inconnu')));
    await assertFails(setDoc(doc(db, 'users', 'inconnu'), { familyId: FID }));
    await assertFails(getDoc(doc(db, 'invites', CODE)));
    await assertFails(setDoc(doc(db, 'families', 'fam9'), { name: 'X', joinCode: 'XXX234', memberUids: ['inconnu'], members: {} }));
    await assertFails(updateDoc(doc(db, 'families', FID), { memberUids: arrayUnion('inconnu'), 'members.inconnu': member('inconnu'), joinWith: CODE }));
    await assertFails(getDoc(doc(db, 'config', 'acces')));
  });

  it('adresse non vérifiée ou retirée de la liste : accès coupé, même pour un membre', async () => {
    await assertFails(getDoc(doc(as('papa', { email_verified: false }), 'families', FID)));
    await assertFails(getDoc(doc(as('papa', { email: 'autre@test.fr' }), 'families', FID)));
    await assertSucceeds(getDoc(doc(as('papa', { email: 'PAPA@test.fr' }), 'families', FID)));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'config', 'acces'), { emails: ['maman@test.fr'] }));
    await assertFails(getDoc(doc(as('papa'), 'families', FID)));
    await assertFails(getDocs(collection(as('papa'), 'families', FID, 'recipes')));
  });

  it('sans liste d’accès, la base reste fermée', async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'config', 'acces')));
    await assertFails(getDoc(doc(as('papa'), 'families', FID)));
  });

  it('la liste d’accès se gère depuis l’appli, sans pouvoir s’en retirer', async () => {
    const ref = doc(as('papa'), 'config', 'acces');
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { emails: ['papa@test.fr', 'maman@test.fr', 'intrus@test.fr', 'mamie@test.fr'] }));
    await assertFails(updateDoc(ref, { emails: ['maman@test.fr'] }));
    await assertFails(updateDoc(ref, { emails: ['papa@test.fr'], admin: true }));
    await assertFails(updateDoc(ref, { emails: ['papa@test.fr', ...Array.from({ length: 50 }, (_, i) => `x${i}@test.fr`)] }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(as('papa'), 'config', 'autre'), { emails: ['papa@test.fr'] }));
  });

  it('changer le code d’invitation rend l’ancien inutilisable', async () => {
    const papa = as('papa');
    await assertSucceeds(setDoc(doc(papa, 'invites', 'NEW345'), { familyId: FID }));
    await assertSucceeds(updateDoc(doc(papa, 'families', FID), { joinCode: 'NEW345' }));
    await assertSucceeds(deleteDoc(doc(papa, 'invites', CODE)));
    const ref = doc(as('maman'), 'families', FID);
    const old = await assertSucceeds(getDoc(doc(as('maman'), 'invites', CODE)));
    expect(old.exists()).toBe(false);
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: CODE }));
    await assertSucceeds(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: 'NEW345' }));
  });

  it('une personne extérieure ne peut pas supprimer un code', async () => {
    await assertFails(deleteDoc(doc(as('intrus'), 'invites', CODE)));
  });

  it('un membre retiré de la famille perd aussitôt l’accès', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      updateDoc(doc(ctx.firestore(), 'families', FID), { memberUids: ['papa', 'maman'], 'members.maman': member('maman') }),
    );
    await assertSucceeds(getDoc(doc(as('maman'), 'families', FID)));
    await assertSucceeds(
      updateDoc(doc(as('papa'), 'families', FID), { memberUids: arrayRemove('maman'), 'members.maman': deleteField() }),
    );
    await assertFails(getDoc(doc(as('maman'), 'families', FID)));
    await assertFails(getDocs(collection(as('maman'), 'families', FID, 'recipes')));
  });
});
