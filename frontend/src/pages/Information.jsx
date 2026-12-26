import React, { useLayoutEffect } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Mail } from "lucide-react";
import pages from "../content/information.json";
import "./information.css";

export const projectEmail = "hizmettakasi@gmail.com";
export const isInformationPage = path => Object.hasOwn(pages, path);
const legal = ["gizlilik-politikasi", "kullanim-kosullari", "kvkk"];
const related = {
  hakkimizda: ["nasil-calisir", "sss", "iletisim"],
  "nasil-calisir": ["sss", "iletisim"],
  sss: ["nasil-calisir", "iletisim", "kvkk"],
  "gizlilik-politikasi": ["kvkk", "iletisim"],
  "kullanim-kosullari": ["kvkk", "gizlilik-politikasi", "iletisim"],
  iletisim: ["sss", "kvkk"],
  kvkk: ["gizlilik-politikasi", "kullanim-kosullari", "iletisim"],
};

export function FooterLinks() {
  return <div className="footlinks">
    {["hakkimizda", "nasil-calisir", "iletisim", "sss", ...legal].map(path =>
      <a key={path} href={`/#/${path}`}>{path === "kvkk" ? "KVKK" : pages[path].title}</a>)}
  </div>;
}

function Text({ value }) {
  return value.split(/(https:\/\/[^\s]+|[\w.+-]+@[\w.-]+\.[a-z]+|KVKK Aydınlatma Metni|Gizlilik Politikası)/g)
    .map((part, i) => {
      if (part.startsWith("https://")) return <a key={i} href={part}>{part}</a>;
      if (part.includes("@")) return <a key={i} href={"mailto:" + part}>{part}</a>;
      if (part === "KVKK Aydınlatma Metni") return <a key={i} href="#/kvkk">{part}</a>;
      if (part === "Gizlilik Politikası") return <a key={i} href="#/gizlilik-politikasi">{part}</a>;
      return part;
    });
}

function Blocks({ items }) {
  return items.map((item, i) => Array.isArray(item)
    ? <ul key={i}>{item.map(line => <li key={line}><Text value={line} /></li>)}</ul>
    : <p key={i}><Text value={item} /></p>);
}

export default function Information({ path, section }) {
  const { title, intro, sections } = pages[path];
  const hasContents = legal.includes(path);
  useLayoutEffect(() => {
    const previous = document.title;
    document.title = path === "kvkk" ? title : title + " · Hizmet Takası";
    const target = document.getElementById("info-" + section);
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    } else window.scrollTo(0, 0);
    return () => { document.title = previous; };
  }, [path, section, title]);
  return <article className="info-page">
    <div className="info-trail" role="navigation" aria-label="Sayfa yolu">
      <a href="#/">Ana sayfa</a><ChevronRight size={15} aria-hidden="true" />
      <span aria-current="page">{path === "kvkk" ? "KVKK" : title}</span>
    </div>
    <h1>{title}</h1>
    <div className={hasContents ? "info-layout legal-layout" : "info-layout"}>
      {hasContents && <aside className="info-contents" aria-label="İçindekiler">
        <h2>İçindekiler</h2>
        {sections.map(({ heading }, i) =>
          <a key={heading} href={`#/${path}?bolum=${i + 1}`} aria-current={section === String(i + 1) ? "location" : undefined}>
            {heading}
          </a>)}
      </aside>}
      <div className="info-copy">
        <Blocks items={intro} />
        {sections.map(({ heading, body, step }, i) => path === "sss"
          ? <details key={heading}>
              <summary>{heading}<ChevronDown size={19} aria-hidden="true" /></summary>
              <Blocks items={body} />
            </details>
          : <section key={heading} className={step ? "info-step" : ""}>
              <h2 id={"info-" + (i + 1)} tabIndex={-1}>
                {step ? <><span>{heading.split(".")[0]}</span>{heading.replace(/^\d+\. /, "")}</> : heading}
              </h2>
              <Blocks items={body} />
            </section>)}
        {["hakkimizda", "nasil-calisir"].includes(path) && <div className="row info-actions">
          <a className="btn" href="#/uye">Topluluğa katıl <ArrowRight size={17} /></a>
          <a className="btn outline" href="#/kesfet">Hizmetleri keşfet</a>
        </div>}
        {path === "iletisim" && <a className="btn info-actions" href={"mailto:" + projectEmail}>
          <Mail size={18} /> E-posta gönder
        </a>}
      </div>
    </div>
    <div className="info-related">
      <h2>İlgili bağlantılar</h2>
      <div className="row">
        {related[path].map(to => <a className="link" key={to} href={"#/" + to}>
          {to === "kvkk" ? "KVKK Aydınlatma Metni" : pages[to].title}<ArrowRight size={15} />
        </a>)}
      </div>
    </div>
  </article>;
}
