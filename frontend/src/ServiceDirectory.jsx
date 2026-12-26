import React, { useRef, useEffect } from "react";
import {
  LayoutGrid,
  GraduationCap,
  Palette,
  Monitor,
  Languages,
  Music,
  Leaf,
  Camera,
  Users,
  Car,
  Sparkles,
  PawPrint,
  HeartPulse,
  Layers,
  ChevronLeft,
  ChevronRight,
  List,
} from "lucide-react";

const icons = [
  GraduationCap,
  Palette,
  Monitor,
  Languages,
  Music,
  Leaf,
  Camera,
  Users,
  Car,
  Layers,
  Sparkles,
  PawPrint,
  HeartPulse,
];

export function CategorySlider({ categories, active, choose }) {
  const track = useRef(null);
  useEffect(() => {
    const el = track.current;
    const current = el.querySelector('[aria-pressed="true"]');
    if (current)
      el.scrollTo({
        left: current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2,
      });
  }, [active, categories]);

  function move(direction) {
    const el = track.current;
    el.scrollBy({ left: direction * el.clientWidth * 0.75 });
  }
  function navigate(event) {
    const buttons = [...track.current.children];
    const index = buttons.indexOf(event.target);
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length].focus();
  }

  return (
    <div className="block stack category-browser">
      <h2>Kategorileri keşfet</h2>
      <div className="category-slider">
        <button
          className="icon"
          aria-label="Kategorileri sola kaydır"
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <div
          ref={track}
          className="scroll"
          role="group"
          aria-label="Kategoriler"
          onKeyDown={navigate}
        >
          {[{ id: -1, name: "Tümü" }, ...categories].map(({ name, id }) => {
            const Icon = icons[id] ?? LayoutGrid;
            return (
              <button
                key={id}
                className="btn"
                aria-pressed={id === active}
                onClick={() => choose(id)}
              >
                <Icon aria-hidden="true" />
                {name}
              </button>
            );
          })}
        </div>
        <button
          className="icon"
          aria-label="Kategorileri sağa kaydır"
          onClick={() => move(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

export function ServiceDirectory({ categories, active, showListings }) {
  return (
    <div className="service-directory paper">
      {categories
        .filter((c) => active === -1 || c.id === active)
        .map((c) => (
          <section key={c.id}>
            <div className="directory-heading row between">
              <h3>{c.name}</h3>
              {showListings && (
                <a className="btn" href={`#/kesfet?cat=${c.id}&sonuclar=1`}>
                  <List aria-hidden="true" size={20} /> Kategorideki tüm ilanları göster
                </a>
              )}
            </div>
            <div
              className="service-links"
              style={{ "--count": c.services.length }}
            >
              {c.services.map((s) => (
                <a key={s.id} href={serviceLink(s, c.id)}>
                  {s.name}
                </a>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}

export function serviceLink(service, categoryId) {
  return (
    "#/kesfet?cat=" +
    categoryId +
    "&service=" +
    encodeURIComponent(service.id)
  );
}
