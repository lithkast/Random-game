// Word bank, grouped by length. Common words, good for phone-typing practice.
window.WORD_BANK = (`
cat dog run eat bit arm leg eye ear jaw rot cry axe gun hit mud fog sun sky
red bad mad sad hot ice owl bat rat web bug toe lip hip rib gum fly die dig
grave bones brain flesh blood ghost skull teeth crawl moan dark night fear
storm creep scary death drool bite rotten shovel spine claws hands mouth
groan shamble decay limbs horde swarm virus cure lab doctor siren alarm
house fence road truck shell ammo reload bullet rifle pistol shotgun knife
torch light flash lamp candle match smoke fire burn flame ashes cinder
forest woods river bridge tunnel subway street alley garage market church
tower castle prison school office hotel diner motel cabin farm barn field
apple bread water juice snack candy pizza burger toast honey lemon melon
happy angry quick slow brave smart crazy lucky silly tired hungry thirsty
zombie undead corpse coffin tomb crypt casket mummy vampire werewolf monster
survive escape defend attack protect hunter shelter outpost barrier
infected outbreak pandemic quarantine radiation mutation epidemic
hospital ambulance helicopter generator flashlight walkie radio signal
keyboard practice accuracy precision quickly perfect improve faster typing
midnight graveyard cemetery haunted nightmare darkness shadows whisper
terrible horrible dreadful frightful ghastly gruesome hideous wretched
abandoned forgotten crumbling shattered splintered tangled twisted
backpack bandage medicine antidote vaccine syringe compass binoculars
lantern matches blanket canteen rations supplies batteries crowbar hammer
window door stairs attic cellar basement kitchen bedroom hallway closet
phone screen thumb finger swipe letter word space enter shift
banana orange grape cherry peach mango carrot potato onion garlic pepper
purple yellow silver golden crimson scarlet emerald violet
thunder lightning hurricane blizzard tornado earthquake volcano
adventure dangerous mysterious incredible impossible unbelievable
`).trim().split(/\s+/).filter((w, i, a) => a.indexOf(w) === i);

// Short phrases for bosses (each word is a separate "hit").
window.BOSS_PHRASES = [
  "you shall not pass",
  "the dead walk again",
  "run for your life",
  "brains are for dinner",
  "type faster or die",
  "the night is long",
  "no one gets out alive",
  "keep your thumbs ready",
  "they are coming for you",
  "aim with your fingers",
];
