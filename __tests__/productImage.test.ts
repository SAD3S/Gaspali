import { chooseImage, frontImageUrl, imageFolder, imageKey, isOffImage, pickImage, type OffSearchHit } from '@/domain/productImage';

const hit = (code: string, name: string, scans = 0, rev = 3): OffSearchHit => ({
  code, product_name: name, unique_scans_n: scans, images: { selected: { front: { fr: { rev } } } },
});
const url = (folder: string, rev = 3) => `https://images.openfoodfacts.org/images/products/${folder}/front_fr.${rev}.200.jpg`;

describe('photo trouvée par le nom', () => {
  it('normalise la clé', () => {
    expect(imageKey('Compote pommes 4x100g')).toBe('compote pommes');
    expect(imageKey('Crème fraîche')).toBe('creme fraiche');
  });

  it("construit l'adresse de la photo de face", () => {
    expect(imageFolder('3017620422003')).toBe('301/762/042/2003');
    expect(imageFolder('12345678')).toBe('12345678');
    expect(frontImageUrl(hit('8715700033235', 'Ketchup', 0, 87))).toBe(url('871/570/003/3235', 87));
    expect(frontImageUrl({ code: '871', product_name: 'x' })).toBeNull();
    // Pas de photo en français : une autre langue.
    expect(frontImageUrl({ code: '3017620422003', images: { selected: { front: { de: { rev: 5 } } } } }))
      .toBe('https://images.openfoodfacts.org/images/products/301/762/042/2003/front_de.5.200.jpg');
  });

  it('garde les produits qui commencent par le bon mot, le plus scanné en premier', () => {
    const hits = [
      hit('3000000000001', 'Gnocchi aux pommes de terre', 900),
      hit('3000000000002', 'Pommes de terre vapeur', 10),
      hit('3000000000003', 'Pommes de terre de Noirmoutier', 50),
    ];
    expect(pickImage('Pommes de terre', hits)).toBe(url('300/000/000/0003'));
  });

  it('accepte singulier et pluriel', () => {
    expect(pickImage('Courgettes', [hit('3000000000004', 'Courgette bio')])).toBe(url('300/000/000/0004'));
  });

  it("préfère les initiales à la photo d'un autre produit", () => {
    expect(pickImage('Bananes', [hit('3000000000005', 'Banania original')])).toBeNull();
    expect(pickImage('Camembert', [hit('3000000000006', 'Brie de Meaux')])).toBeNull();
    expect(pickImage('Ketchup heinz', [hit('3000000000007', 'Ketchup Amora')])).toBeNull();
    expect(pickImage('', [])).toBeNull();
  });
});

describe('photo affichée', () => {
  const off = 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_fr.3.200.jpg';
  const found = 'https://images.openfoodfacts.org/images/products/300/000/000/0001/front_fr.3.200.jpg';
  const own = 'file:///data/user/0/app/files/photos/abc.jpg';
  const none = new Set<string>();

  it('reconnaît les photos Open Food Facts', () => {
    expect(isOffImage(off)).toBe(true);
    expect(isOffImage('https://static.openfoodfacts.org/x.jpg')).toBe(true);
    expect(isOffImage(own)).toBe(false);
    expect(isOffImage('https://evil.example/openfoodfacts.org/x.jpg')).toBe(false);
    expect(isOffImage(null)).toBe(false);
  });

  it('ta photo passe toujours, option active ou non', () => {
    expect(chooseImage(own, found, true, none)).toBe(own);
    expect(chooseImage(own, found, false, none)).toBe(own);
  });

  it('option désactivée : ni code-barres ni recherche par nom', () => {
    expect(chooseImage(off, null, false, none)).toBeNull();
    expect(chooseImage(null, found, false, none)).toBeNull();
  });

  it('option active : code-barres, puis recherche par nom', () => {
    expect(chooseImage(off, found, true, none)).toBe(off);
    expect(chooseImage(null, found, true, none)).toBe(found);
  });

  it("ta photo introuvable (prise sur l'autre téléphone) : on retombe sur Open Food Facts", () => {
    expect(chooseImage(own, found, true, new Set([own]))).toBe(found);
    expect(chooseImage(own, found, false, new Set([own]))).toBeNull();
  });
});
