export const parts = {
  Fit: [
    'Fit coupon',
    'Three pairs of holes with 13 mm between centers.',
    'The pairs give each pin 0.15, 0.25 or 0.35 mm of clearance per side. The smaller holes test three pilot diameters.',
    'The marks face up. The sample key on plate 00 is for fit checks only.',
  ],
  Pivot_key_L: [
    'Hinge key',
    'A pivot and a stop pin on one base.',
    'The 6 mm pivot and 3.8 mm stop pin sit 13 mm apart. Flipping the key lets the same part fit the opposite hinge.',
    'Both pins stand upright. Their bases can split between layers. Each key needs a guard.',
  ],
  Carrier_L: [
    'Hinge bracket',
    'A curved slot limits the swing of the cradle.',
    'The 9 mm bracket has a 6.5 mm pivot bore in this model. The stop pin follows a 4.5 mm wide slot on a 13 mm radius.',
    'The pivot bore runs vertically. The horizontal pilot holes for the guard screws still need a fit check.',
  ],
  Key_guard_L: [
    'Key guard',
    'A lip keeps the hinge key from sliding out.',
    'The thick end sits against the bracket. The thin end overlaps the key head with 0.4 mm of axial clearance.',
    'The outer face rests on the plate. Tightening the screws cannot correct a warped guard.',
  ],
  Saddle: [
    'Battery cradle',
    'A hinged tray with finger recesses on both sides.',
    'A 1.2 mm recess leaves a 2.8 mm floor. The pivot, stop and latch holes measure 6.5, 4.3 and 5.6 mm across.',
    'The outer face rests on the plate. The thin roof over the latch hole is only 1.4 mm thick.',
  ],
  Body_riser: [
    'Latch housing',
    'The guide slot and mounting posts share one body.',
    'The faceplate closes the opening for the bolt. The slot guides the slider 4 mm away, 11 mm left and 4 mm back.',
    'The slot faces down. Layers 16 and 33 bridge spans of about 14.4 and 12.6 mm.',
  ],
  Faceplate: [
    'Latch faceplate',
    'The cover also guides the bolt.',
    'Four M2 × 10 screws hold the plate. The 4.4 mm recesses put the heads about 0.3 mm below the surface in the model.',
    'The outer face rests on the plate. Sagging around the holes can leave screw heads sticking out.',
  ],
  Bolt: [
    'Latch bolt',
    'A sliding pin with 11 mm of travel.',
    'The 5 mm pin has 0.3 mm of clearance on each side of the latch hole. The thumb slider moves across the slot in the bolt.',
    'The bolt stands 49 mm tall on a narrow base. Layer 63 bridges the slot.',
  ],
  Thumb: [
    'Thumb slider',
    'Three grooves distinguish the latch by touch.',
    'A round post follows the slot while a square tab moves the bolt. The slider has no automatic return or interlock.',
    'The thumb surface faces down. Each of the three grooves is 0.6 mm deep.',
  ],
  Guide: [
    'Guide rail',
    'Two identical rails enclose the sliding clamp.',
    'The rails split lengthwise around the T-shaped head, leaving 0.35 mm of clearance per side. Four M3 screws connect them to the backplate.',
    'The flat outer face rests on the plate. Stray filament in the channel can obstruct the 18 mm stroke.',
  ],
  Shoe: [
    'Upper plug clamp',
    'A T-shaped head slides between the rails.',
    'Four M2 nuts fit into the head. The model allows for a 22.5 × 14 × 8 mm plug body and two pads, each 0.4 mm thick under compression.',
    'The cable exit faces down. The actual plug dimensions and pad compression still need checking.',
  ],
  Grip: [
    'Lower plug clamp',
    'A recessed arrow marks the direction of travel.',
    'Four M2 × 16 screws join the clamp halves. The 6.84 mm opening assumes a 5 mm cable.',
    'The cable exit faces down. The plug can slip even when the clamp reaches the end of its travel.',
  ],
  Spine: [
    'Backplate',
    'One plate aligns the hinges, rails and latch.',
    'The 5 mm plate replaces two separate beams. It has ten screw recesses and four through holes for the rails. The roof support remains disconnected.',
    'The mounting face rests on the plate. The two long arms can warp.',
  ],
  Cover: [
    'Cable cover',
    'Two rows of ribs separate eight cable loops.',
    'The cover and ribs form one part. The last rib has a sloped base. Cable diameter and the length of the stiff section behind the plug remain unverified.',
    'The broad face rests on the plate. The sliced grooves are about 0.8 to 1 mm deep. Cable springback remains untested.',
  ],
};

export const specs = [
  ['Fit test', 'The coupon and sample key test pin clearance. Neither part belongs in the assembly.'],
  ['Hinges', 'Each side uses the same three parts. The guard overlaps the key head without touching it in the model.'],
  ['Battery cradle', 'The thinner floor ends at layer 14. A slope begins on layer 15 to clear the battery during removal.'],
  ['Slide latch', 'The bolt stands upright. The housing has two bridges over the slot, at layers 16 and 33.'],
  ['Plug and rails', 'Two identical rails form a channel for the upper clamp. Stray filament can jam the slide.'],
  ['Backplate', 'The long arms need to stay flat. Ten recesses keep screw heads below the back surface.'],
  ['Cable cover', 'This plate uses the most material. The cable diameter and bend limits still need checking.'],
];

export const steps = [
  ['Plug clamp', 'Two pads grip the dummy plug. Four screws pass through the lower clamp into nuts in the upper half.'],
  ['Guide rails', 'Two rails close around the T-shaped head. Four screws hold the rails to the backplate.'],
  ['Slide latch', 'The faceplate captures the retracted bolt and thumb slider. Two screws attach the housing to the backplate.'],
  ['Hinge brackets', 'Two screws hold each bracket. The space between the inner faces measures 173 mm.'],
  ['Cradle and guards', 'The empty cradle has about 1 mm of space on each side. The keys enter from the outside and the guards keep them in place.'],
  ['Cable cover', 'The ribs face the backplate. Four screws connect the empty cover to the plate from behind.'],
  ['Bench mockup', 'A light, empty box stands in for the battery. The latch can look closed without engaging. Load capacity remains untested.'],
];
