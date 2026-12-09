import Image from "next/image";
import { siteAsset } from "@/lib/site-path";

export function WeddingFilm() {
  return <section className="wedding-film" aria-label="A moving portrait of Shreya and Nikhil">
    <div className="wedding-film-copy"><p className="eyebrow">A little glimpse of us</p><h2>With love, from<br/><em>Shreya & Nikhil</em></h2></div>
    <div className="wedding-film-frame"><Image src={siteAsset("/film/nikhil-shreya-film.gif")} alt="An animated portrait of Shreya and Nikhil dressed in yellow, surrounded by flowers" fill unoptimized sizes="(max-width: 700px) 100vw, 60vw" /></div>
  </section>;
}
