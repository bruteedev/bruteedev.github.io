/* Site behaviour — no dependencies, no network requests.
   Everything here is an enhancement: with JavaScript switched off the page
   still reads, links and (via the visitor's email app) sends enquiries. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  /* Swap an element's contents (written out longhand so older Safari is happy). */
  const setChildren = (el, ...nodes) => {
    while (el.firstChild) el.removeChild(el.firstChild);
    nodes.forEach((node) => el.appendChild(node));
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canObserve = "IntersectionObserver" in window;
  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  /* ── Links within the page glide, but only once the page has loaded ──
     The stylesheet makes links within the page glide to their place once "is-loaded" is
     on the page. It is put there here, after everything has arrived (the lettering too)
     and the browser has drawn it. Until then the browser jumps, so a visitor who follows
     a link straight to one offer lands on it at once. (Asked to glide there while the
     page was still loading, Safari sometimes stopped part-way down the page.) */
  const whenLoaded = () => {
    const lettering = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    const glideFromNowOn = () => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => document.documentElement.classList.add("is-loaded"));
      });
    };
    Promise.race([lettering, wait(1500)]).then(glideFromNowOn, glideFromNowOn);
  };
  if (document.readyState === "complete") whenLoaded();
  else window.addEventListener("load", whenLoaded, { once: true });

  /* ── Two points of typesetting, for every text on the page ──
     1. A word with a hyphen in it ("follow-up", "one-off", "5-working-day") is kept whole.
        A browser may break such a word at its hyphen at the end of a line; each is wrapped
        here so that it moves to the next line in one piece. (A few are wrapped by hand in
        index.html, class "nb", and work without this script. Doing it here covers the
        rest, and anything you write later.) */
  const page = $("main");
  if (page) {
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    const withHyphen = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || !/[A-Za-z0-9]-[A-Za-z0-9]/.test(node.nodeValue)) continue;
      if (parent.closest(".nb, .board, .sr-only, svg, select, textarea, script, style")) continue;
      /* A box that lays its contents out side by side would treat the wrapped word as a
         separate piece: leave those alone. */
      if (/flex|grid/.test(getComputedStyle(parent).display)) continue;
      withHyphen.push(node);
    }
    withHyphen.forEach((node) => {
      const parts = node.nodeValue.split(/([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)/);
      if (parts.length < 3) return;
      const pieces = document.createDocumentFragment();
      parts.forEach((part, index) => {
        if (index % 2) {
          const whole = document.createElement("span");
          whole.className = "nb";
          whole.textContent = part;
          pieces.append(whole);
        } else if (part) {
          pieces.append(document.createTextNode(part));
        }
      });
      node.replaceWith(pieces);
    });
  }

  /* 2. No paragraph ends on a single word. Browsers can be asked to tidy the last line
        of a paragraph themselves ("text-wrap: pretty"), but some cannot yet (Firefox,
        older Safari) and those that can do not always manage it. So the last two words
        are tied together here with a no-break space, which always works. (The stylesheet
        asks for "pretty" only where this script is not running: the two together broke
        lines a word or two early.) Headings, captions and other short lines are left
        alone: the stylesheet evens those out, in every browser. */
  if (page) {
    const evened = ".about__where p, .starts__aside, .flow__dim, .promises li, .offer__meta, .ai__rule";
    $$("main p, main li, main summary, .site-footer__blurb").forEach((el) => {
      if (el.matches(evened) || el.closest(".board, .form__status") || $("p, li, ul, ol", el)) return;
      if (el.textContent.trim().split(/\s+/).length < 4) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {
        if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
      }
      /* Find the last space in the paragraph, looking back from its end (the last word
         may be inside a link, or follow a phrase that is kept whole). */
      let tail = 0; /* how many letters come after that space */
      for (let i = nodes.length - 1; i >= 0 && i >= nodes.length - 3; i -= 1) {
        const node = nodes[i];
        const text = i === nodes.length - 1 ? node.nodeValue.replace(/\s+$/, "") : node.nodeValue;
        const cut = text.search(/\s(?=\S*$)/);
        if (cut < 0) {
          tail += text.length;
          continue;
        }
        tail += text.length - cut - 1;
        /* Only when the last word is a short one: tying a long word to its neighbour
           could leave a hole at the end of the line above. */
        if (tail > 0 && tail <= 14) {
          node.nodeValue = node.nodeValue.slice(0, cut) + "\u00a0" + node.nodeValue.slice(cut + 1);
        }
        break;
      }
    });
  }

  /* ── Footer year ── */
  $$("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });

  /* ── "Back to site" on the privacy notice goes back to where you were ──
     A visitor who opens the notice from the enquiry form has usually typed something
     into it. Going back (rather than loading the home page afresh) returns them to the
     form with their words still in it. Only when they came here from this site;
     otherwise the link is an ordinary link to the home page. */
  $$("[data-back]").forEach((link) => {
    link.addEventListener("click", (event) => {
      let cameFromThisSite = false;
      try {
        cameFromThisSite = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
      } catch (error) {
        cameFromThisSite = false;
      }
      if (cameFromThisSite && window.history.length > 1) {
        event.preventDefault();
        window.history.back();
      }
    });
  });

  /* ── Mobile menu ── */
  const header = $(".site-header");
  const toggle = $(".nav-toggle");
  const nav = $("#site-nav");
  if (header && toggle && nav) {
    const label = $(".nav-toggle__label", toggle);
    const isOpen = () => header.classList.contains("nav-open");
    /* Keep the open menu inside the screen (it scrolls if it is taller, e.g. a phone held sideways). */
    const fitMenu = () => {
      nav.style.maxHeight = isOpen()
        ? `${Math.max(160, window.innerHeight - header.getBoundingClientRect().bottom)}px`
        : "";
    };
    const setOpen = (open) => {
      header.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (label) label.textContent = open ? "Close" : "Menu";
      fitMenu();
    };
    const closeIfOutside = (event) => {
      if (isOpen() && !header.contains(event.target)) setOpen(false);
    };
    window.addEventListener("resize", fitMenu);
    window.addEventListener("scroll", fitMenu, { passive: true });
    toggle.addEventListener("click", () => setOpen(!isOpen()));
    /* A tap on the dimmed page under the open menu (which is drawn by the header itself)
       closes the menu and does nothing else. */
    header.addEventListener("click", (event) => {
      if (event.target === header && isOpen()) setOpen(false);
    });
    /* On each link rather than on the menu as a whole, so screen readers do not
       describe the menu itself as "clickable". */
    $$("a", nav).forEach((link) => link.addEventListener("click", () => setOpen(false)));
    /* "pointerdown" as well as "click": iPhones only send clicks for taps on links and buttons. */
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("click", closeIfOutside);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });
    const wide = window.matchMedia("(min-width: 941px)");
    if (wide.addEventListener) {
      wide.addEventListener("change", (event) => {
        if (event.matches) setOpen(false);
      });
    }
  }

  /* ── "Ask for a scope check" joins the header on a phone or tablet ──
     Once the two big buttons at the top of the page have scrolled out of sight, the same
     button is shown in the header, so the main action is always one tap away. It leaves
     again at the top of the page, and while the contact section itself is on screen
     (you are already where it would take you). The stylesheet only shows it on screens
     narrow enough to have the menu button; a wide screen has it in the menu already. */
  const headerAsk = $(".header-ask");
  const topButtons = $(".hero__cta");
  if (header && headerAsk && topButtons && canObserve) {
    let pastTopButtons = false;
    let atContact = false;
    const brand = $(".brand", header);
    const showAsk = () => {
      const wanted = pastTopButtons && !atContact;
      header.classList.toggle("has-ask", wanted);
      if (!wanted || !toggle || !brand || getComputedStyle(headerAsk).display === "none") return;
      /* If there is no room for it between the mark and the menu button (a very narrow
         screen, or text set very large), it is left out and the name stays. */
      const edge = headerAsk.parentElement.getBoundingClientRect().right;
      const fits =
        toggle.getBoundingClientRect().right <= edge + 0.5 &&
        headerAsk.getBoundingClientRect().left >= brand.getBoundingClientRect().right;
      if (!fits) header.classList.remove("has-ask");
    };
    window.addEventListener("resize", showAsk);
    new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          /* gone from view, and gone upwards (not simply further down the page) */
          pastTopButtons = !entry.isIntersecting && entry.boundingClientRect.bottom < 120;
        });
        showAsk();
      },
      { rootMargin: "-64px 0px 0px 0px" } /* "in view" means clear of the header */
    ).observe(topButtons);
    const contact = $("#contact");
    if (contact) {
      new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            atContact = entry.isIntersecting;
          });
          showAsk();
        },
        { rootMargin: "-35% 0px -35% 0px" } /* the middle of the screen is in the section */
      ).observe(contact);
    }
  }

  /* ── Keyboard focus never hides under the sticky header ──
     Browsers scroll a newly focused control into view, but when tabbing backwards some
     count "partly visible behind the header" as good enough. This nudges it clear. */
  if (header) {
    /* Only while the Tab key is doing the moving: a click, a tap or this script putting
       the cursor somewhere must not set off a second scroll. */
    let tabbing = false;
    document.addEventListener("keydown", (event) => {
      if (event.key === "Tab") tabbing = true;
    }, true);
    document.addEventListener("pointerdown", () => {
      tabbing = false;
    }, true);
    document.addEventListener("focusin", (event) => {
      const el = event.target;
      if (!tabbing || !(el instanceof Element) || header.contains(el) || el.closest("dialog")) return;
      if (getComputedStyle(header).position !== "sticky") return;
      const gap = el.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      if (gap < 8) window.scrollBy({ top: gap - 16, behavior: "instant" });
    });
  }

  /* ── Offer filters ── */
  const chips = $$(".chip[data-filter]");
  const offers = $$(".offer[data-cat]");
  const offersStatus = $("#offers-status");
  /* Each row gets a name of its own, so browsers that can will slide the rows
     to their new places when the list is filtered. */
  offers.forEach((offer, index) => {
    offer.style.viewTransitionName = `offer-${index + 1}`;
  });

  /* The filter that is wanted right now. The list is always drawn from this, so if a
     sliding animation is still on its way when something else changes the filter, the
     list ends up showing the latest choice, never a stale one. */
  let wanted = "all";
  const fits = (offer) => wanted === "all" || offer.dataset.cat === wanted;
  const render = () => {
    offers.forEach((offer) => {
      offer.hidden = !fits(offer);
    });
    chips.forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.filter === wanted)));
  };

  const applyFilter = (cat, { announce = true, animate = true } = {}) => {
    wanted = cat;
    if (animate && !reduceMotion && typeof document.startViewTransition === "function") {
      document.startViewTransition(render);
    } else {
      render();
    }
    const shown = offers.filter(fits).length;
    const chosen = chips.find((chip) => chip.dataset.filter === cat);
    if (offersStatus) {
      offersStatus.textContent = announce
        ? `Showing ${shown} ${shown === 1 ? "offer" : "offers"}: ${chosen ? chosen.dataset.label : "All offers"}.`
        : "";
    }
  };

  chips.forEach((chip) => {
    const cat = chip.dataset.filter;
    const count = cat === "all" ? offers.length : offers.filter((o) => o.dataset.cat === cat).length;
    chip.dataset.label = chip.textContent.trim();
    if (!count) {
      chip.hidden = true; /* no offers of this type at the moment */
      return;
    }
    const badge = document.createElement("span");
    badge.className = "chip__n";
    badge.textContent = String(count);
    badge.setAttribute("aria-hidden", "true");
    chip.append(badge);
    chip.addEventListener("click", () => {
      applyFilter(cat);
      /* On a phone the row slides sideways: bring a half-hidden choice fully into view. */
      if (typeof chip.scrollIntoView === "function") {
        chip.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
      }
    });
  });

  /* The row of filters fades out at its right-hand edge while there is more to slide to. */
  const filterRow = $(".filters");
  if (filterRow) {
    const markEnd = () => {
      filterRow.classList.toggle("is-end", filterRow.scrollLeft + filterRow.clientWidth >= filterRow.scrollWidth - 4);
    };
    filterRow.addEventListener("scroll", markEnd, { passive: true });
    window.addEventListener("resize", markEnd);
    markEnd();
  }

  /* Links that point at one offer must never land on a row the filter has hidden. */
  const showAllQuietly = () => {
    if (wanted !== "all") applyFilter("all", { announce: false, animate: false });
  };
  $$('a[href^="#offer-"]').forEach((link) => link.addEventListener("click", showAllQuietly));

  /* ── Each offer's two controls say which offer they belong to ──
     Sighted visitors see that from the row; in a screen reader's list of links,
     nine identical "Ask about this" would be no help. Done here rather than by hand,
     so an offer you add gets it too. */
  offers.forEach((offer) => {
    const title = $("h3", offer);
    if (!title) return;
    const name = title.textContent.trim();
    if (!title.id) title.id = `${offer.id || "offer"}-title`;
    offer.setAttribute("aria-labelledby", title.id);
    $$("[data-ask]", offer).forEach((control) => {
      control.setAttribute("aria-label", `${control.textContent.trim()}: ${name}`);
    });
    /* The "full scope" button is given the offer's name as words that only a screen
       reader meets, rather than as a label: with a label, NVDA says the button's own
       words a second time after "button" (heard in a real NVDA run). */
    $$(".scope summary", offer).forEach((summary) => {
      const whose = document.createElement("span");
      whose.className = "sr-only";
      whose.textContent = `: ${name}`;
      summary.append(whose);
    });
  });

  /* ── The form says what the chosen offer costs ──
     Under "What do you need help with?" the price and the note from that offer's own
     slip are shown, so nobody has to scroll back up to check. The words are read from
     the offer itself, so there is nothing to keep in step by hand. */
  const offerSelect = $("#f-offer");
  const offerHint = offerSelect ? document.createElement("p") : null;
  const showOfferHint = () => {
    if (!offerHint) return;
    const offer = offers.find((o) => {
      const ask = $("[data-ask]", o);
      return ask && ask.dataset.ask === offerSelect.value;
    });
    const tidy = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
    const price = offer ? tidy($(".price", offer)) || tidy($(".badge--later", offer)) : "";
    const note = offer ? tidy($(".offer__meta", offer)) : "";
    if (!price && !note) {
      offerHint.hidden = true;
      setChildren(offerHint);
      offerSelect.removeAttribute("aria-describedby");
      return;
    }
    const parts = [];
    if (price) {
      const strong = document.createElement("b");
      strong.textContent = price;
      parts.push(strong);
    }
    if (note) parts.push(document.createTextNode(`${price ? " · " : ""}${note}`));
    setChildren(offerHint, ...parts);
    offerHint.hidden = false;
    offerSelect.setAttribute("aria-describedby", offerHint.id);
  };
  if (offerHint) {
    offerHint.id = "f-offer-hint";
    offerHint.className = "field__hint";
    offerHint.hidden = true;
    offerSelect.insertAdjacentElement("afterend", offerHint);
    offerSelect.addEventListener("change", showOfferHint);
    /* After the form is cleared, and when a browser has kept an earlier choice. */
    if (offerSelect.form) offerSelect.form.addEventListener("reset", () => window.setTimeout(showOfferHint, 0));
    window.addEventListener("pageshow", showOfferHint);
    showOfferHint();
  }

  /* ── "Ask about this" buttons pre-select the offer in the contact form ── */
  const askAbout = (wanted) => {
    if (!offerSelect || !wanted) return;
    const option = [...offerSelect.options].find((o) => o.value === wanted || o.text === wanted);
    if (option) offerSelect.value = option.value;
    showOfferHint();
    /* Point the choice out once the page has scrolled to the form. */
    window.setTimeout(() => {
      offerSelect.classList.remove("is-picked");
      void offerSelect.offsetWidth;
      offerSelect.classList.add("is-picked");
    }, 500);
    /* With a mouse and keyboard, put the cursor in the message box. Not on a touch
       screen: the keyboard would jump up and hide the name and email fields. */
    const message = $("#f-message");
    if (message && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      window.setTimeout(() => message.focus({ preventScroll: true }), 650);
    }
  };
  $$(".offer [data-ask]").forEach((btn) => {
    btn.addEventListener("click", () => askAbout(btn.dataset.ask));
  });

  /* ── "Prefer to talk?" goes to the phone-number box and puts the cursor in it ── */
  const callback = $("[data-callback]");
  const phoneBox = $("#f-phone");
  if (callback && phoneBox) {
    callback.addEventListener("click", (event) => {
      event.preventDefault();
      (phoneBox.closest(".field") || phoneBox).scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
      phoneBox.focus({ preventScroll: true });
    });
  }

  /* ── Scope sheet: an offer's full scope in a slide-in panel ── */
  const sheet = $("#scope-sheet");
  if (sheet && typeof sheet.showModal === "function") {
    const sheetBody = $("#sheet-body");
    const sheetAsk = $("#sheet-ask");

    /* While the panel is open the page behind stays still. The padding stands in for
       the scrollbar that disappears, so nothing jumps sideways. */
    const lockScroll = () => {
      const gap = window.innerWidth - document.documentElement.clientWidth;
      document.documentElement.style.overflow = "hidden";
      if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    };
    const unlockScroll = () => {
      document.documentElement.style.overflow = "";
      document.body.style.paddingRight = "";
    };
    sheet.addEventListener("close", unlockScroll);

    const finishClose = () => {
      if (!sheet.classList.contains("is-closing")) return;
      sheet.classList.remove("is-closing");
      sheet.close();
    };
    const closeSheet = () => {
      if (!sheet.open || sheet.classList.contains("is-closing")) return;
      if (reduceMotion) {
        sheet.close();
        return;
      }
      sheet.classList.add("is-closing");
      window.setTimeout(finishClose, 260); /* in case the animation never runs */
    };
    sheet.addEventListener("animationend", (event) => {
      if (event.target === sheet) finishClose();
    });

    $$(".offer .scope").forEach((details) => {
      const summary = $("summary", details);
      summary.setAttribute("role", "button");
      summary.setAttribute("aria-haspopup", "dialog");
      summary.addEventListener("click", (event) => {
        event.preventDefault();
        if (details.open) {
          details.open = false; /* opened by "find in page" or by printing: a click closes it again */
          return;
        }
        const offer = details.closest(".offer");
        const price = $(".price", offer);
        const ask = $("[data-ask]", offer);
        const body = $(".scope__body", details).cloneNode(true);
        /* In the panel these sit directly under the title, so they become one heading level higher. */
        $$("h4", body).forEach((h4) => {
          const h3 = document.createElement("h3");
          h3.innerHTML = h4.innerHTML;
          h4.replaceWith(h3);
        });
        $("#sheet-title").textContent = $("h3", offer).textContent;
        $("#sheet-tag").textContent = $(".tag", offer).textContent;
        $("#sheet-price").innerHTML = price ? price.innerHTML : "";
        setChildren(sheetBody, body);
        sheetAsk.dataset.ask = ask ? ask.dataset.ask : "";
        sheetAsk.textContent = ask ? ask.textContent : "Ask about this";
        sheet.classList.remove("is-closing");
        lockScroll();
        sheet.showModal();
        sheetBody.scrollTop = 0;
        sheet.scrollTop = 0;
      });
    });

    $(".sheet__close", sheet).addEventListener("click", closeSheet);

    /* A click on the dimmed background closes the panel — but only a click that also
       started there, so selecting text and letting go outside does not.
       These listeners sit on the document, not on the panel: a mouse listener on the
       panel itself makes screen readers call everything inside it "clickable"
       (heard in a real NVDA run). */
    let pressedOnBackdrop = false;
    document.addEventListener("pointerdown", (event) => {
      pressedOnBackdrop = event.target === sheet;
    });
    document.addEventListener("click", (event) => {
      if (event.target === sheet && pressedOnBackdrop && sheet.open) closeSheet();
      pressedOnBackdrop = false;
    });

    sheet.addEventListener("cancel", (event) => {
      event.preventDefault(); /* Escape: close with the same animation */
      closeSheet();
    });

    /* Arrow keys, Page Up/Down, Home, End and Space scroll the scope text from anywhere in the panel. */
    sheet.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest("a, button") && (event.key === " " || event.key === "Enter")) return;
      const scroller = sheetBody.scrollHeight > sheetBody.clientHeight + 1 ? sheetBody : sheet;
      const page = scroller.clientHeight * 0.85;
      const steps = { ArrowDown: 56, ArrowUp: -56, PageDown: page, PageUp: -page, " ": event.shiftKey ? -page : page };
      if (Object.prototype.hasOwnProperty.call(steps, event.key)) scroller.scrollTop += steps[event.key];
      else if (event.key === "Home") scroller.scrollTop = 0;
      else if (event.key === "End") scroller.scrollTop = scroller.scrollHeight;
      else return;
      event.preventDefault();
    });

    sheetAsk.addEventListener("click", () => {
      sheet.classList.remove("is-closing");
      unlockScroll();
      sheet.close();
      askAbout(sheetAsk.dataset.ask);
    });
  }

  /* ── The questions ──
     The sheet is marked "has-open" while any answer is open (the stylesheet then lets
     each column be its own stack), and the button in the strip across its top opens
     every answer at once, then closes them again. */
  const faq = $(".faq");
  if (faq) {
    const answers = $$("details", faq);
    const openAll = $(".faq__all", faq);
    const syncFaq = () => {
      const open = answers.filter((item) => item.open).length;
      faq.classList.toggle("has-open", open > 0);
      if (openAll) openAll.textContent = open === answers.length ? "Close all" : "Open all";
    };
    answers.forEach((item) => item.addEventListener("toggle", syncFaq));
    if (openAll && answers.length) {
      openAll.hidden = false;
      openAll.addEventListener("click", () => {
        const opening = answers.some((item) => !item.open);
        answers.forEach((item) => {
          item.open = opening;
        });
        syncFaq();
      });
    }
    syncFaq();
  }

  /* ── Highlight the current section in the menu ── */
  const navLinks = $$('.site-nav ul a[href^="#"]');
  /* Watch every section, so links clear when the visitor is in one without a menu entry. */
  const sections = $$("main > section");
  if (navLinks.length && sections.length && canObserve) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            const current = link.getAttribute("href") === `#${entry.target.id}`;
            if (current) link.setAttribute("aria-current", "true");
            else link.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    sections.forEach((section) => spy.observe(section));
  }

  /* ── Printing: open every "full scope" and answer so the paper copy is complete ── */
  let openedForPrint = [];
  window.addEventListener("beforeprint", () => {
    openedForPrint = $$("details").filter((item) => !item.open);
    openedForPrint.forEach((item) => {
      item.open = true;
    });
  });
  window.addEventListener("afterprint", () => {
    openedForPrint.forEach((item) => {
      item.open = false;
    });
    openedForPrint = [];
  });

  /* ── Things that happen once, the first time a part of the page is seen ──
     Until then everything is simply there, fully drawn: if this never runs, nothing is missing. */
  const whenSeen = (target, run, options) => {
    if (!target || !canObserve) return;
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watcher.disconnect();
      run();
    }, options);
    watcher.observe(target);
  };
  /* The four small drawings draw themselves just before they scroll into view. Once
     they have, the row is marked "settled": from then on, pointing at a card redraws
     its drawing (the stylesheet does that). */
  const starts = $(".starts");
  whenSeen(
    starts,
    () => {
      starts.classList.add("is-drawn");
      window.setTimeout(() => {
        starts.classList.remove("is-drawn");
        starts.classList.add("is-settled");
      }, 2600);
    },
    { rootMargin: "0px 0px 80px 0px" }
  );
  /* The four promises under the first screen are ticked, one after another, the first
     time the strip is seen. */
  const promises = $(".promises");
  whenSeen(promises, () => promises.classList.add("is-ticked"), { rootMargin: "0px 0px -4% 0px" });
  /* The heavy rules of the strip of starting points, and the one over "A good fit for"
     in About, are drawn across, left to right, the first time they are properly on screen. */
  $$(".starts, .kinds").forEach((strip) => {
    whenSeen(strip, () => strip.classList.add("is-ruled"), { rootMargin: "0px 0px -12% 0px" });
  });
  /* The stamp comes down once the example scope is properly on screen. */
  const how = $(".how");
  if (how) whenSeen($(".paper", how) || how, () => how.classList.add("is-seen"), { threshold: 0.35 });

  /* ── White sheets are laid on the page as you reach them ──
     Each offer, the sheet of questions, the example scope, the switch drawing, the form
     (and each customer's words, once that section is switched on) rises a little into
     place the first time it comes into view; sheets that
     arrive together follow one another. The stylesheet only holds a sheet back once
     "lays" is on the page, which happens here, so if this never runs nothing is hidden. */
  const sheets = $$(".offer, .faq, .said, .paper__stack, .gate__sheet, .contact .form");
  if (sheets.length && canObserve && !reduceMotion) {
    document.documentElement.classList.add("lays");
    const layer = new IntersectionObserver(
      (entries) => {
        let together = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          layer.unobserve(el);
          el.style.transitionDelay = `${together * 70}ms`;
          together += 1;
          el.classList.add("is-laid");
          /* Once it has settled, the delay is taken off again. */
          window.setTimeout(() => {
            el.style.transitionDelay = "";
          }, 1200);
        });
      },
      { rootMargin: "0px 0px -6% 0px" }
    );
    sheets.forEach((el) => layer.observe(el));
    /* Paper has no "coming into view": everything is laid before printing. */
    window.addEventListener("beforeprint", () => {
      sheets.forEach((el) => el.classList.add("is-laid"));
    });
  }

  /* ── "AI, honestly": the switch ──
     A draft leaves "AI drafts it" and stops at the open switch, where it waits.
     "You approve" is a key: only when the visitor presses it does the switch close and
     the draft reach "It goes out". Once the draft has arrived nothing moves by itself,
     which is the point of the drawing. Without this script the drawing simply shows the
     switch open, with "You approve" as a plain label. */
  const gate = $("[data-gate]");
  const gateLabel = gate ? $(".gate__switch b", gate) : null;
  if (gate && gateLabel) {
    const line = $(".gate__line", gate);
    const lever = $(".gate__lever", gate);
    const boxes = $$(".gate__box", gate);
    const tag = $("[data-gate-meta]", gate);
    const said = $("[data-gate-said]", gate);
    const canMove = Boolean(!reduceMotion && typeof gate.animate === "function" && line && lever && boxes.length >= 2);

    /* The label becomes a real key. */
    const key = document.createElement("button");
    key.type = "button";
    key.className = "gate__key";
    key.setAttribute("aria-pressed", "false");
    if ($("#gate-hint")) key.setAttribute("aria-describedby", "gate-hint");
    while (gateLabel.firstChild) key.appendChild(gateLabel.firstChild);
    gateLabel.replaceWith(key);
    gate.classList.add("is-live");

    /* If the row of the drawing does not fit in its sheet (text set large on a narrow
       screen), the whole drawing is drawn smaller by exactly as much as it takes, so that
       each box keeps its words on one line and it still reads as a switch. The stylesheet
       makes every size in the drawing a multiple of one unit; "--gs" shrinks that unit. */
    const fitRow = () => {
      if (!line) return;
      gate.style.removeProperty("--gs");
      gate.classList.add("is-measuring");
      const edges = getComputedStyle(line);
      const wanted =
        $$(".gate__step", line).reduce((sum, step) => sum + step.getBoundingClientRect().width, 0) +
        parseFloat(edges.paddingLeft) +
        parseFloat(edges.paddingRight);
      const room = line.clientWidth;
      gate.classList.remove("is-measuring");
      if (wanted > room + 0.5) gate.style.setProperty("--gs", String(Math.max(0.5, Math.floor((room / wanted) * 1000 - 8) / 1000)));
    };
    fitRow();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRow);

    /* Where the dot starts, where it waits (the switch's first contact) and where it ends. */
    const places = () => {
      const base = line.getBoundingClientRect();
      const first = boxes[0].getBoundingClientRect();
      const last = boxes[boxes.length - 1].getBoundingClientRect();
      const arm = lever.getBoundingClientRect();
      const y = arm.top - base.top + arm.height / 2;
      const spot = (x) => `translate(${Math.round(x - 5.5)}px, ${Math.round(y - 5.5)}px)`;
      return {
        from: spot(first.right - base.left),
        hold: spot(arm.left - base.left + (arm.width * 8) / 72),
        to: spot(last.left - base.left),
      };
    };
    const finished = (animation) =>
      new Promise((resolve) => {
        animation.onfinish = resolve;
        animation.oncancel = resolve;
      });
    const pace = { easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" };
    const newDot = () => {
      const dot = document.createElement("span");
      dot.className = "flow__pulse";
      dot.setAttribute("aria-hidden", "true"); /* decoration: never an empty line for a screen reader */
      line.appendChild(dot);
      return dot;
    };
    /* The tag in the corner of the sheet says where things stand. */
    const say = (text) => {
      if (!tag) return;
      tag.textContent = text;
      tag.classList.add("board__meta--ok");
      tag.classList.remove("is-pop");
      void tag.offsetWidth;
      tag.classList.add("is-pop");
    };

    let dot = null;
    let stage = "idle"; /* idle, arriving, waiting, going, sent */
    /* Hold the dot at the switch with plain styles, so it stays put if the window is resized. */
    const park = () => {
      if (!dot) return;
      dot.getAnimations().forEach((animation) => animation.cancel());
      dot.style.transform = places().hold;
      dot.style.opacity = "1";
    };
    const arrive = async () => {
      if (stage !== "idle") return;
      stage = "arriving";
      const at = places();
      dot = newDot();
      await finished(
        dot.animate(
          [
            { transform: at.from, opacity: 0 },
            { transform: at.from, opacity: 1, offset: 0.15 },
            { transform: at.hold, opacity: 1 },
          ],
          { ...pace, duration: 800 }
        )
      );
      if (stage !== "arriving") return;
      stage = "waiting";
      park();
      gate.classList.add("is-waiting");
    };
    const approve = async () => {
      if (stage === "going" || stage === "sent") return;
      const wasWaiting = stage === "waiting";
      stage = "going";
      key.setAttribute("aria-pressed", "true");
      gate.classList.remove("is-waiting");
      gate.classList.add("is-approved");
      say("Approved");
      if (canMove) {
        if (!dot) dot = newDot();
        if (!wasWaiting) park(); /* pressed before the draft had arrived: it starts from the switch */
        await wait(420);
        const at = places();
        dot.style.transform = "";
        dot.style.opacity = "";
        await finished(
          dot.animate(
            [
              { transform: at.hold, opacity: 1 },
              { transform: at.to, opacity: 1, offset: 0.85 },
              { transform: at.to, opacity: 0 },
            ],
            { ...pace, duration: 760 }
          )
        );
        dot.remove();
        dot = null;
      }
      gate.classList.add("is-sent");
      stage = "sent";
      say("Approved and sent");
      if (said) said.textContent = "Approved and sent.";
    };
    key.addEventListener("click", approve);
    if (canMove) {
      whenSeen(gate, arrive, { threshold: 0.75 });
    }
    window.addEventListener("resize", () => {
      fitRow();
      if (canMove && stage === "waiting") park();
    });
  }

  /* ── The top of the page behaves like a drawing board: with a mouse, a crosshair
     follows the pointer and reads off where it is. Purely decorative, so it is
     hidden from screen readers and left out for touch screens and reduced motion. ── */
  const hero = $(".hero");
  if (hero && !reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const sight = document.createElement("div");
    sight.className = "sight";
    sight.setAttribute("aria-hidden", "true");
    const upright = document.createElement("span");
    upright.className = "sight__v";
    const level = document.createElement("span");
    level.className = "sight__h";
    const readout = document.createElement("span");
    readout.className = "sight__read";
    sight.append(upright, level, readout);
    hero.prepend(sight);
    let x = 0;
    let y = 0;
    let at = [0, 0];
    let inside = false;
    let overBlue = true;
    let queued = false;
    const four = (n) => String(Math.max(0, n)).padStart(4, "0");
    /* The border of the drawing sheet (wide screens) reads off where the pointer is,
       like a map reference: the letter above it and the number beside it are picked out. */
    const refRows = [$(".hero__refs--across", hero), $(".hero__refs--down", hero)];
    const lit = [null, null];
    const pickRef = (which, where) => {
      const row = refRows[which];
      let cell = null;
      if (row && where !== null) {
        const box = row.getBoundingClientRect();
        const size = which === 0 ? box.width : box.height;
        const index = size > 0 ? Math.floor(((where - (which === 0 ? box.left : box.top)) / size) * row.children.length) : -1;
        if (index >= 0 && index < row.children.length) cell = row.children[index];
      }
      if (cell === lit[which]) return;
      if (lit[which]) lit[which].classList.remove("is-at");
      if (cell) cell.classList.add("is-at");
      lit[which] = cell;
    };
    const paint = () => {
      queued = false;
      pickRef(0, inside ? at[0] : null);
      pickRef(1, inside ? at[1] : null);
      upright.style.transform = `translateX(${x}px)`;
      level.style.transform = `translateY(${y}px)`;
      /* Normally below and to the right of the pointer; to its left near the right-hand edge. */
      const flip = x > hero.clientWidth - 118;
      readout.style.transform = `translate(${flip ? x - 104 : x + 12}px, ${y + 12}px)`;
      readout.textContent = `X ${four(x)}  Y ${four(y)}`;
      /* The read-out only shows over empty blue, never on top of the words. */
      sight.classList.toggle("is-clear", overBlue);
    };
    hero.addEventListener("pointermove", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      const box = hero.getBoundingClientRect();
      x = Math.round(event.clientX - box.left);
      y = Math.round(event.clientY - box.top);
      at = [event.clientX, event.clientY];
      inside = true;
      /* Over empty blue only: neither the pointer nor the read-out beside it may be on words. */
      const words = "h1, p, a, button, li, figcaption, .board";
      const flip = x > hero.clientWidth - 118;
      const under = document.elementFromPoint(event.clientX + (flip ? -52 : 52), event.clientY + 18);
      overBlue =
        !(event.target instanceof Element && event.target.closest(words)) &&
        !(under instanceof Element && hero.contains(under) && under.closest(words));
      sight.classList.add("is-on");
      if (!queued) {
        queued = true;
        window.requestAnimationFrame(paint);
      }
    });
    hero.addEventListener("pointerleave", () => {
      sight.classList.remove("is-on");
      inside = false;
      pickRef(0, null);
      pickRef(1, null);
    });
  }

  /* ── The drawing at the top: enquiries routed onto one board ──
     The wires between the three sources and the rows are worked out from where the
     boxes actually are, so they stay true at any screen size.
     The short story it tells: an enquiry comes in from the web form and is given an
     owner, a status and a next step; it is answered; then the follow-up rule chases a
     quiet quote. It plays up to three times while it is on screen, with a rest in
     between, and the button under the drawing stops it or plays it again.
     Each source is also a button: press one to see which enquiries came in that way. */
  const flow = $("[data-flow]");
  if (flow) {
    const stage = $(".flow__stage", flow);
    const svg = $(".flow__wires", flow);
    const board = $(".board", flow);
    const meta = $("[data-board-meta]", board);
    const rule = $("[data-rule]", flow);
    const control = $(".flow__replay", flow);
    const said = $("[data-flow-said]", flow);
    const NS = "http://www.w3.org/2000/svg";
    const canTravel = Boolean(window.CSS && CSS.supports && CSS.supports("offset-path", 'path("M0 0L1 1")'));
    const round = (n) => Math.round(n * 10) / 10;
    const wires = {}; /* one entry for each wire: its shape, its line and the dot on its end */
    let run = 0; /* goes up each time the sequence starts or is stopped, so an older one ends quietly */

    /* What the corner of the board says at each point in the story, and the two status
       labels the story writes. */
    const WORDS = {
      waiting: "1 needs action today",
      answered: "1 needs action today",
      done: "All caught up",
      replied: "Replied",
      chased: "Follow-up sent",
    };
    const PLAYS = 3; /* how many times the story plays by itself */
    const REST = 6000; /* the rest between two plays, in milliseconds */

    /* Line each source up with its own rows, however many there are. A source with
       no rows on the board is left out of the drawing. */
    const sourceList = $(".flow__sources", flow);
    const sourceNodes = $$(".flow__node", flow);
    const rowsFrom = (name) => $$(`.board__row[data-from="${name}"]`, board);
    const rowCounts = sourceNodes.map((node) => rowsFrom(node.dataset.source).length);
    sourceNodes.forEach((node, index) => {
      node.hidden = rowCounts[index] === 0;
    });
    if (sourceList && rowCounts.some((count) => count > 0)) {
      sourceList.style.setProperty(
        "--source-rows",
        rowCounts.filter((count) => count > 0).map((count) => `calc(var(--row) * ${count})`).join(" ")
      );
    }

    /* The rows the story changes, as they are written in the page. */
    const initial = $$("[data-row]", board).map((row) => ({
      row,
      pillClass: $("[data-pill]", row).className,
      pillText: $("[data-pill]", row).textContent,
      sub: $("[data-sub]", row).textContent,
    }));
    const initialMeta = meta ? meta.textContent : "";
    /* On a phone the stylesheet holds two of the board's columns as wide as the longest
       wording each will show, so that nothing re-wraps (and moves the page) when the
       story changes a wording. It reads the wordings from "data-widest", one to a line.
       They are written here from the story's own words, so a word changed above or in
       the page needs no second edit. */
    const strip = $(".board__bar", board);
    if (strip && meta) strip.dataset.widest = [initialMeta, WORDS.waiting, WORDS.answered, WORDS.done].join("\n");
    initial.forEach((state) => {
      const later = { patio: WORDS.replied, paving: WORDS.chased }[state.row.dataset.row];
      if (later) state.row.dataset.widest = [state.pillText, later].join("\n");
    });
    /* The enquiry that arrives, and what it is given, in the order it is given it:
       its name, an owner, a status and a next step. */
    const arriving = $('[data-row="patio"]', board);
    const pieces = arriving
      ? [$(".board__job b", arriving), $(".avatar", arriving), $("[data-pill]", arriving), $("[data-sub]", arriving)].filter(Boolean)
      : [];

    /* A box's position measured from the corner of the drawing. */
    const place = (el) => {
      const a = el.getBoundingClientRect();
      const b = stage.getBoundingClientRect();
      return {
        left: a.left - b.left,
        right: a.right - b.left,
        top: a.top - b.top,
        bottom: a.bottom - b.top,
        cx: a.left - b.left + a.width / 2,
        cy: a.top - b.top + a.height / 2,
      };
    };

    /* Across, down (or up) at "turn", across again, with rounded corners. */
    const across = (x1, y1, x2, y2, turn) => {
      if (Math.abs(y2 - y1) < 1.5) return `M${round(x1)} ${round(y1)}H${round(x2)}`;
      const dir = y2 > y1 ? 1 : -1;
      const inward = turn > x1 ? 1 : -1; /* which way the first length runs to reach the turn */
      const onward = x2 > turn ? 1 : -1; /* and which way the last length leaves it (it may double back) */
      const r = Math.min(10, Math.abs(y2 - y1) / 2, Math.abs(turn - x1), Math.abs(x2 - turn));
      return (
        `M${round(x1)} ${round(y1)}H${round(turn - inward * r)}` +
        `Q${round(turn)} ${round(y1)} ${round(turn)} ${round(y1 + dir * r)}` +
        `V${round(y2 - dir * r)}` +
        `Q${round(turn)} ${round(y2)} ${round(turn + onward * r)} ${round(y2)}H${round(x2)}`
      );
    };

    /* On a narrow screen the three sources sit in one row above the board. If they would
       not fit (a very narrow screen, or text set large) the row is tightened: first the
       small pictures are left out, then the words are set a little smaller. */
    const fitSources = () => {
      if (!sourceList) return;
      const shown = sourceNodes.filter((node) => !node.hidden);
      sourceList.classList.remove("is-tight", "is-tighter");
      if (shown.length < 2) return;
      /* Only when they are in a row: on a wide screen they stand in a column beside the board. */
      const inRow = Math.abs(shown[0].getBoundingClientRect().top - shown[1].getBoundingClientRect().top) < 2;
      if (!inRow) return;
      const tooWide = () =>
        shown[shown.length - 1].getBoundingClientRect().right > sourceList.getBoundingClientRect().right + 1;
      if (!tooWide()) return;
      sourceList.classList.add("is-tight");
      if (tooWide()) sourceList.classList.add("is-tighter");
    };

    /* Work out every wire. Lines that are already there are moved rather than made
       again, so one that is part-way through drawing itself carries on. */
    const draw = () => {
      fitSources();
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      svg.setAttribute("viewBox", `0 0 ${round(box.width)} ${round(box.height)}`);
      const b = place(board);
      const nodes = sourceNodes.filter((node) => !node.hidden);
      const wanted = {};

      const set = (key, d, endX, endY, modifier = "") => {
        wanted[key] = true;
        let wire = wires[key];
        if (!wire) {
          const path = document.createElementNS(NS, "path");
          path.setAttribute("class", `flow__wire${modifier ? ` flow__wire--${modifier}` : ""}`);
          /* Measured as "1 long" whatever its real length, which is what lets it draw itself in. */
          if (!modifier) path.setAttribute("pathLength", "1");
          const end = document.createElementNS(NS, "circle");
          end.setAttribute("r", "3.5");
          end.setAttribute("class", `flow__end${modifier ? ` flow__end--${modifier}` : ""}`);
          svg.appendChild(path);
          svg.appendChild(end);
          wire = { path, end };
          wires[key] = wire;
        }
        wire.d = d;
        wire.path.setAttribute("d", d);
        wire.end.setAttribute("cx", String(round(endX)));
        wire.end.setAttribute("cy", String(round(endY)));
      };

      if (nodes.length) {
        const sideBySide = place(nodes[0]).right <= b.left + 1;
        nodes.forEach((node, index) => {
          const s = place(node);
          const name = node.dataset.source;
          if (sideBySide) {
            /* Each source turns at its own distance, so no two wires share an upright. */
            const turn = s.right + (b.left - s.right) * (0.3 + 0.2 * index);
            rowsFrom(name).forEach((row, n) => {
              const r = place(row);
              set(`${name}-${n}`, across(s.right, s.cy, b.left, r.cy, turn), b.left, r.cy);
            });
          } else {
            set(`${name}-0`, `M${round(s.cx)} ${round(s.bottom)}V${round(b.top)}`, s.cx, b.top);
          }
        });

        if (rule) {
          const q = place(rule);
          const target = $('[data-row="paving"]', board);
          if (sideBySide && target) {
            /* Up the margin to the right of the board and into the row it chases. */
            const r = place(target);
            const margin = Math.min(box.width - 4, b.right + 12);
            const turn = Math.max(q.right + 10, margin);
            set("rule", across(q.right, q.cy, b.right, r.cy, turn), b.right, r.cy, "rule");
          } else {
            const x = q.left + 26;
            set("rule", `M${round(x)} ${round(q.top)}V${round(b.bottom)}`, x, b.bottom, "rule");
          }
        }
      }

      Object.keys(wires).forEach((key) => {
        if (wanted[key]) return;
        wires[key].path.remove();
        wires[key].end.remove();
        delete wires[key];
      });
    };

    /* The wire that leads to a row: its own where the sources stand beside the
       board, the one shared wire where they stand above it. */
    const wireTo = (row) => {
      const from = row.dataset.from;
      const own = `${from}-${rowsFrom(from).indexOf(row)}`;
      return wires[own] ? own : `${from}-0`;
    };

    /* One dot along one wire. Resolves when it arrives (at once if dots cannot travel here). */
    const pulse = (key, id, duration = 900, plain = false) =>
      new Promise((resolve) => {
        const wire = wires[key];
        if (!wire || !canTravel || reduceMotion || id !== run) {
          resolve();
          return;
        }
        /* A short wire is crossed quickly, a long one at the pace asked for. */
        const time = Math.min(duration, Math.max(360, wire.path.getTotalLength() * 4.5));
        const dot = document.createElement("span");
        dot.className = plain ? "flow__pulse flow__pulse--plain" : "flow__pulse";
        dot.setAttribute("aria-hidden", "true");
        dot.style.offsetPath = `path("${wire.d}")`;
        stage.appendChild(dot);
        const done = () => {
          dot.remove();
          resolve();
        };
        const journey = dot.animate(
          [
            { offsetDistance: "0%", opacity: 0 },
            { opacity: 1, offset: 0.12 },
            { opacity: 1, offset: 0.9 },
            { offsetDistance: "100%", opacity: 0 },
          ],
          { duration: time, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "both" }
        );
        journey.onfinish = done;
        journey.oncancel = done;
      });

    const replay = (el, className) => {
      el.classList.remove(className);
      void el.offsetWidth;
      el.classList.add(className);
    };

    const setMeta = (text, allDone, lively = true) => {
      if (!meta) return;
      meta.textContent = text;
      meta.classList.toggle("board__meta--ok", allDone);
      if (lively) replay(meta, "is-pop");
      else meta.classList.remove("is-pop");
    };

    const update = (rowName, pillClass, pillText, subText, metaText, allDone, lively = true) => {
      const row = $(`[data-row="${rowName}"]`, board);
      /* If the row has been taken out of the page, the corner of the board still moves on. */
      if (row) {
        const pill = $("[data-pill]", row);
        pill.className = `pill ${pillClass}`.trim();
        pill.textContent = pillText;
        $("[data-sub]", row).textContent = subText;
        if (lively) {
          replay(pill, "is-pop");
          replay(row, "is-updated");
        }
      }
      setMeta(metaText, allDone, lively);
    };

    /* Put the board back as it is written in the page. "waiting" also empties the
       slot the new enquiry is about to land in. */
    const restore = (waiting) => {
      initial.forEach((state) => {
        const pill = $("[data-pill]", state.row);
        pill.className = state.pillClass;
        pill.textContent = state.pillText;
        $("[data-sub]", state.row).textContent = state.sub;
        state.row.classList.remove("is-updated");
      });
      const empty = Boolean(waiting && arriving);
      if (arriving) arriving.classList.toggle("is-empty", empty);
      pieces.forEach((piece) => {
        piece.style.visibility = empty ? "hidden" : "";
        piece.classList.remove("is-pop");
      });
      setMeta(empty ? WORDS.waiting : initialMeta, false, false);
      $$(".flow__pulse", stage).forEach((dot) => dot.remove());
    };

    /* The finished picture, with nothing moving: what is left when the story is stopped. */
    const settle = () => {
      restore(false);
      stage.classList.remove("is-waiting");
      update("patio", "pill--booked", WORDS.replied, "Replied 09:31", WORDS.answered, false, false);
      update("paving", "", WORDS.chased, "Chased 10:05", WORDS.done, true, false);
    };

    /* The wires draw themselves in, one after another, top to bottom. */
    const drawIn = () => {
      stage.classList.remove("is-waiting");
      const rank = (key) => {
        if (key === "rule") return 1000;
        const [name, n] = key.split("-");
        return sourceNodes.findIndex((node) => node.dataset.source === name) * 10 + Number(n);
      };
      Object.keys(wires)
        .sort((a, b) => rank(a) - rank(b))
        .forEach((key, index) => {
          const { path, end } = wires[key];
          if (typeof path.animate !== "function") return;
          const timing = { duration: 620, delay: 80 * index, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" };
          if (key === "rule") {
            path.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, delay: 80 * index + 200 });
          } else {
            path.style.strokeDasharray = "1";
            const drawing = path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing);
            const tidy = () => {
              path.style.strokeDasharray = "";
            };
            drawing.onfinish = tidy;
            drawing.oncancel = tidy;
          }
          end.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 80 * index + 520, fill: "backwards" });
        });
    };

    /* The button under the drawing: "Stop" while the story is playing, "Play it again" after. */
    const showControl = (mode) => {
      if (!control) return;
      const icon = $("use", control);
      const label = $("[data-flow-label]", control);
      if (icon) icon.setAttribute("href", mode === "stop" ? "#i-stop" : "#i-replay");
      if (label) label.textContent = mode === "stop" ? "Stop" : "Play it again";
      control.setAttribute(
        "aria-label",
        mode === "stop" ? "Stop the diagram’s animation" : "Play it again: replays the diagram’s short animation"
      );
      control.hidden = false;
    };

    let plays = 0;
    let state = "idle"; /* idle, starting, playing, resting, waiting (scrolled away between plays) or stopped */
    let onScreen = false;
    const inView = () => onScreen && !document.hidden;

    const play = async (withWires) => {
      const id = (run += 1);
      state = "playing";
      showControl("stop");
      restore(true);
      if (withWires) {
        /* The typeface arriving moves the boxes, so wait for it before drawing the wires in. */
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        if (id !== run) return;
        draw();
        drawIn();
        await wait(1150);
      } else {
        replay(board, "is-rewind");
        await wait(800);
      }
      if (id !== run) return;
      if (arriving) {
        /* An enquiry comes in from the web form… */
        await pulse(wireTo(arriving), id, 950);
        if (id !== run) return;
        /* …and is given an owner, a status and a next step, one after another. */
        arriving.classList.remove("is-empty");
        replay(arriving, "is-updated");
        for (const piece of pieces) {
          piece.style.visibility = "";
          replay(piece, "is-pop");
          await wait(240);
          if (id !== run) return;
        }
        setMeta(initialMeta, false);
        await wait(1150);
        if (id !== run) return;
        /* It is answered… */
        update("patio", "pill--booked", WORDS.replied, "Replied 09:31", WORDS.answered, false);
        await wait(1150);
        if (id !== run) return;
      }
      /* …and the follow-up rule chases the quiet quote. */
      await pulse("rule", id, 1100);
      if (id !== run) return;
      update("paving", "", WORDS.chased, "Chased 10:05", WORDS.done, true);
      await wait(900);
      if (id !== run) return;
      plays += 1;
      if (plays >= PLAYS) {
        state = "stopped";
        showControl("again");
        return;
      }
      state = "resting";
      await wait(REST);
      if (id !== run) return;
      if (inView()) play(false);
      else state = "waiting"; /* it carries on when it is back on screen */
    };

    const stop = () => {
      run += 1;
      plays = PLAYS;
      state = "stopped";
      settle();
      /* Any wire still drawing itself in is finished at once. */
      if (typeof svg.getAnimations === "function") {
        try {
          svg.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
        } catch (error) {
          /* an older browser: the wires finish by themselves in under a second */
        }
      }
      showControl("again");
    };

    /* Each source is a small key. Pressing one sends a dot down its wires and marks
       the rows it feeds; screen readers are told which enquiries those are. */
    const lit = new Map();
    const light = (row) => {
      window.clearTimeout(lit.get(row));
      row.classList.add("is-lit");
      lit.set(row, window.setTimeout(() => row.classList.remove("is-lit"), 1400));
    };
    const hint = $("[data-flow-hint]", flow);
    sourceNodes.forEach((node) => {
      const box = $(".flow__box", node);
      if (!box) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = box.className;
      while (box.firstChild) button.appendChild(box.firstChild);
      if (hint && hint.id) button.setAttribute("aria-describedby", hint.id);
      box.replaceWith(button);
      let busy = false;
      button.addEventListener("click", () => {
        if (busy) return; /* its dots are still on their way */
        busy = true;
        window.setTimeout(() => {
          busy = false;
        }, 1600);
        const rows = rowsFrom(node.dataset.source);
        const keys = rows.map(wireTo).filter((key, index, all) => all.indexOf(key) === index);
        Promise.all(keys.map((key) => pulse(key, run, 700, true))).then(() => {
          busy = false;
          rows.filter((row) => !row.classList.contains("is-empty")).forEach(light);
        });
        if (said) {
          const names = rows.map((row) => $(".board__job b", row).textContent.trim()).join(", ");
          said.textContent = "";
          window.setTimeout(() => {
            said.textContent = `${button.textContent.trim()}: ${names}.`;
          }, 60);
        }
      });
    });

    draw();
    /* Boxes move when the typeface arrives or the window changes size: move the wires with them. */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    if ("ResizeObserver" in window) {
      let queued = false;
      new ResizeObserver(() => {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(() => {
          queued = false;
          draw();
        });
      }).observe(stage);
    } else {
      window.addEventListener("resize", draw);
    }

    if (!reduceMotion && canObserve) {
      /* From here on this script is in charge of the board (see "held-back" in the styles). */
      flow.classList.add("is-live");
      stage.classList.add("is-waiting");
      restore(true);
      const wake = () => {
        if (!inView()) return;
        if (state === "idle") {
          state = "starting";
          wait(450).then(() => play(true)); /* let the headline arrive first */
        } else if (state === "waiting") {
          play(false);
        }
      };
      new IntersectionObserver(
        (entries) => {
          onScreen = entries[entries.length - 1].isIntersecting;
          wake();
        },
        { threshold: 0.4 }
      ).observe(board);
      document.addEventListener("visibilitychange", wake);
      if (control) {
        control.addEventListener("click", () => {
          if (state === "stopped") {
            plays = PLAYS - 1; /* once more, then it rests for good */
            play(true);
          } else {
            stop();
          }
        });
      }
    }
  }

  /* ── Contact form ── */
  const form = $("#contact-form");
  if (form) {
    const status = $("#form-status");
    const note = $("#form-note");
    const submit = $('button[type="submit"]', form);
    const emailLink = $("[data-contact-email]");
    /* The address comes from the link's target, so relabelling the link never breaks the form. */
    const contactEmail = emailLink
      ? (emailLink.getAttribute("href") || "").replace(/^mailto:/i, "").split("?")[0].trim()
      : "";
    const getEndpoint = () => (form.dataset.endpoint || "").trim();

    /* This script does its own, friendlier checking; without JavaScript the browser's built-in checks apply. */
    form.noValidate = true;

    /* The button says what will actually happen. With a form service connected the
       message is sent from the page; without one it is handed to the visitor's email app. */
    if (getEndpoint()) {
      if (submit.dataset.labelSend) submit.textContent = submit.dataset.labelSend;
    } else if (note) {
      note.insertAdjacentText("afterbegin", "This opens your email app with your message ready to send. ");
    }

    const rules = {
      name: (v) => v.trim().length >= 1 || "Please add your name.",
      email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || "Please add an email address I can reply to.",
      message: (v) => v.trim().length >= 10 || "Please add a line or two about what’s going wrong.",
    };

    const setError = (input, message) => {
      const id = `${input.id}-error`;
      let err = document.getElementById(id);
      if (!message) {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
        if (err) err.remove();
        return;
      }
      if (!err) {
        err = document.createElement("p");
        err.id = id;
        err.className = "field__err";
        input.insertAdjacentElement("afterend", err);
      }
      err.textContent = message;
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", id);
    };

    const copyToClipboard = async (text) => {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
      }
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.select();
      const ok = document.execCommand("copy");
      helper.remove();
      if (!ok) throw new Error("Copy was blocked");
    };

    const showStatus = (message, { error = false, copyText = "" } = {}) => {
      if (!status) return;
      setChildren(status);
      status.classList.toggle("form__status--error", error);
      if (!message) return;
      const text = document.createElement("p");
      text.textContent = message;
      status.append(text);
      /* The message appears under the button, which is often at the very bottom of the
         screen. Bring all of it into view, so that someone coming back from their email
         app sees what happened. */
      window.requestAnimationFrame(() => {
        const box = status.getBoundingClientRect();
        if (box.bottom > window.innerHeight - 12 || box.top < 0) {
          status.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
        }
      });
      if (!copyText) return;
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "btn btn--ghost";
      copy.textContent = "Copy my message instead";
      copy.addEventListener("click", async () => {
        try {
          await copyToClipboard(copyText);
          copy.textContent = "Copied. Paste it into an email";
        } catch (error) {
          copy.textContent = "Couldn’t copy. Please email me directly";
        }
      });
      status.append(copy);
    };

    Object.keys(rules).forEach((name) => {
      const input = form.elements[name];
      input.addEventListener("input", () => {
        if (input.getAttribute("aria-invalid") && rules[name](input.value) === true) setError(input, "");
      });
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showStatus("");

      let firstInvalid = null;
      Object.entries(rules).forEach(([name, test]) => {
        const input = form.elements[name];
        const result = test(input.value);
        setError(input, result === true ? "" : result);
        if (result !== true && !firstInvalid) firstInvalid = input;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const data = {
        name: form.elements.name.value.trim(),
        business: form.elements.business.value.trim(),
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        offer: form.elements.offer.value,
        message: form.elements.message.value.trim(),
      };

      const lines = [`Name: ${data.name}`];
      if (data.business) lines.push(`Business: ${data.business}`);
      lines.push(`Email: ${data.email}`);
      if (data.phone) lines.push(`Phone: ${data.phone}`);
      lines.push(`Interested in: ${data.offer}`, "");
      const details = lines.join("\r\n");
      const plainText = `${details}\r\n${data.message}`;

      /* Spam trap: a hidden field that people never see. Automated form-fillers tend to
         fill it in — and so, now and then, does a visitor's own autofill. So a filled trap
         never loses an enquiry: it just is not sent to the form service, and takes the
         email-app route below instead (which a spam robot cannot use). */
      const trap = form.elements.hp_check;
      const trapped = Boolean(trap && trap.value);

      const endpoint = getEndpoint();
      if (endpoint && !trapped) {
        const label = submit.textContent;
        submit.disabled = true;
        submit.textContent = "Sending…";
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify(data),
          });
          if (!response.ok) throw new Error(`Form service replied ${response.status}`);
          form.reset();
          showStatus("Thanks, your enquiry has been sent. I’ll reply by email within one working day.");
        } catch (error) {
          showStatus(`That didn’t send. Please email ${contactEmail}, or copy your message below.`, {
            error: true,
            copyText: plainText,
          });
        } finally {
          submit.disabled = false;
          submit.textContent = label;
        }
        return;
      }

      /* Email-app route: hand the message to the visitor's own email app. */
      try {
        const mailtoFor = (body) =>
          `mailto:${contactEmail}?subject=${encodeURIComponent(`Enquiry: ${data.offer}`)}&body=${encodeURIComponent(body)}`;
        let mailto = mailtoFor(plainText);

        /* Some email apps cut off very long links. If the message would not fit, the link
           carries a shortened version and the full text goes on the clipboard to paste in. */
        const LINK_LIMIT = 1800;
        const tooLong = mailto.length > LINK_LIMIT;
        let copiedInFull = false;
        if (tooLong) {
          try {
            await copyToClipboard(plainText);
            copiedInFull = true;
          } catch (error) {
            copiedInFull = false;
          }
          const marker = copiedInFull
            ? "…\r\n\r\n[Shortened to fit. The full message is copied, ready to paste here.]"
            : "…\r\n\r\n[Shortened to fit. The rest of this message will follow.]";
          let keep = data.message.length;
          do {
            keep = Math.max(0, keep - 60);
            /* Never cut an emoji in half: that would make the link invalid. */
            const part = data.message.slice(0, keep).replace(/[\uD800-\uDBFF]$/, "");
            mailto = mailtoFor(`${details}\r\n${part}${marker}`);
          } while (keep > 0 && mailto.length > LINK_LIMIT);
        }

        /* The link has to be on the page for Firefox and Safari to follow it. */
        const launcher = document.createElement("a");
        launcher.href = mailto;
        launcher.hidden = true;
        document.body.appendChild(launcher);
        launcher.click();
        launcher.remove();

        if (tooLong && copiedInFull) {
          showStatus(
            `Your email app should now be open. Your message was long, so the full text has been copied: paste it into the email before sending. Nothing opened? Email ${contactEmail} directly.`,
            { copyText: plainText }
          );
        } else if (tooLong) {
          showStatus(
            `Your email app should now be open, but your message was too long to fit in full. Press the button below to copy all of it, then paste it into the email before sending.`,
            { copyText: plainText }
          );
        } else {
          showStatus(
            `Your email app should now be open with your message ready to send. Nothing opened? Email ${contactEmail} directly.`,
            { copyText: plainText }
          );
        }
      } catch (error) {
        showStatus(`I couldn’t open your email app. Please copy your message below and email it to ${contactEmail}.`, {
          error: true,
          copyText: plainText,
        });
      }
    });
  }
})();
