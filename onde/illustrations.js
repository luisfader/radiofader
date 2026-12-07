import("../player/illustrations.js").then(({ rotateIllustrations }) => {
  rotateIllustrations("Europe/Moscow", [
    { src: "../it/art/onde-02.webp", alt: "Наталья играет на фортепиано в кафе начала XX века." },
    { src: "../it/art/onde-03.webp", alt: "Наталья пишет любовное письмо при свете лампы." },
    { src: "../it/art/onde-04.webp", alt: "Наталья гуляет среди роз на закате со своей лисой." },
  ]);
});
