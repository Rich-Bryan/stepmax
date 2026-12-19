export const pets = {
  fox: { species: 'Fox', name: 'Pip', coat: '#FF913E', shade: '#CD5329' },
  cat: { species: 'Cat', name: 'Miso', coat: '#BBB2F5', shade: '#8176BD' },
  dog: { species: 'Puppy', name: 'Biscuit', coat: '#FFD782', shade: '#AC6037' },
  bunny: { species: 'Bunny', name: 'Clover', coat: '#FFF3EA', shade: '#E0B6BC' },
};

export type PetId = keyof typeof pets;
export const petIds = Object.keys(pets) as PetId[];

export type PetProgress = {
  name?: string;
  catches?: number;
};
