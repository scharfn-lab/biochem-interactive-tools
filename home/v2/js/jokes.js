// jokes.js — chemistry and biochemistry joke of the day: [setup, punchline]. The same joke
// shows all day on every screen (picked from the date), and the punchline hides behind a tap.

export const JOKES = [
  ['Why are chemists great at solving problems?', 'They have all the solutions.'],
  ['What did the thermometer say to the graduated cylinder?', 'You may have graduated, but I have more degrees.'],
  ['Why did the enzyme go to therapy?', 'It had too many unresolved substrates.'],
  ['What do you call a tooth in a glass of water?', 'A one-molar solution.'],
  ['Why can you never trust an atom?', 'They make up everything.'],
  ['What did one ion say to the other?', 'I’ve got my ion you.'],
  ['Why did the white bear dissolve in water?', 'It was polar.'],
  ['What is a chemist’s favorite kind of dog?', 'A lab.'],
  ['What did the enzyme say to the activation energy?', 'Don’t worry, I’ll bring you down.'],
  ['What did the protein say after a long day?', 'I’m completely denatured.'],
  ['How did the oxygen and potassium date go?', 'It went OK.'],
  ['Why was the mitochondrion so popular?', 'It was the powerhouse of the party.'],
  ['What do you call an acid with an attitude?', 'A mean-o acid.'],
  ['Want to hear a joke about sodium?', 'Na.'],
  ['What’s the best way to keep a protein from unfolding?', 'Give it a little support: disulfide some bonds.'],
  ['Why do biochemists love glycolysis?', 'It’s ten steps of pure sweetness.'],
  ['What did the DNA say to the other DNA?', 'Do these genes make me look fat?'],
  ['Why did the buffer stay calm?', 'It resisted change.'],
  ['What do you do with a sick chemist?', 'If you can’t helium and you can’t curium, you might as well barium.'],
  ['Why was the hemoglobin so cooperative?', 'Once it got one oxygen, it couldn’t wait for the rest.'],
  ['What kind of fish is made of two sodium atoms?', '2 Na.'],
  ['Why did the noble gas skip the party?', 'It didn’t want to react.'],
  ['What did the substrate say to the enzyme?', 'You complete me.'],
  ['Why did the amino acid stay home?', 'It was feeling a little zwitterionic: neither here nor there.'],
  ['How do you organize a space party for chemists?', 'You planet with periodic tables.'],
  ['Why are proteins so good at relationships?', 'They know how to fold under pressure.'],
  ['What do you call a clown in a chemistry lab?', 'A laughing gas.'],
  ['Why did the inhibitor get kicked out of the club?', 'It kept competing for everyone’s spot.'],
  ['What is a cation afraid of?', 'A dogion.'],
  ['Why did the glucose break up with the hexokinase?', 'It felt trapped once it got phosphorylated.'],
  ['What did the scientist say when he found two helium atoms?', 'HeHe.'],
  ['Why do chemists like nitrates so much?', 'They’re cheaper than day rates.'],
  ['What did the lipid say at the membrane meeting?', 'I’m in favor, but only on one side.'],
  ['Why did the ribosome never get lonely?', 'It was always making new proteins.'],
  ['What do you call a pH of 7 at a party?', 'Totally neutral about the whole thing.'],
  ['Why did Km get a promotion?', 'It reached half the max and kept going.'],
  ['What’s a chemist’s favorite music?', 'Heavy metal.'],
  ['Why are oxidation reactions so stressful?', 'They keep losing electrons. Oil rig, every time.'],
  ['What did the peptide bond say to the water?', 'Please don’t hydrolyze our relationship.'],
  ['Why was the ATP so tired?', 'It kept giving away its last phosphate.'],
];

/** The joke for household day `iso` ("2026-12-20"). Same all day, a different one each day. */
export function jokeFor(iso) {
  const n = Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
  return JOKES[((n % JOKES.length) + JOKES.length) % JOKES.length];
}
