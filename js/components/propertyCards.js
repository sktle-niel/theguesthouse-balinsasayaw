// Property cards share one markup path so names, addresses, and images stay
// in the catalog instead of drifting across the page.
export function renderPropertyCards(container, properties) {
  const cards = properties.map((property) => {
    const card = document.createElement("article");
    card.className = "property-card";

    const photo = document.createElement("img");
    photo.src = property.image;
    photo.alt = property.imageAlt;
    photo.loading = "lazy";

    const body = document.createElement("div");
    body.className = "property-card-body";
    const title = document.createElement("h3");
    title.textContent = property.name;
    const address = document.createElement("p");
    address.className = "property-address";
    address.textContent = property.address;
    const summary = document.createElement("p");
    summary.className = "property-summary";
    summary.textContent = property.summary;
    const explore = document.createElement("a");
    explore.href = "#rooms";
    explore.dataset.property = property.id;
    explore.className = "property-explore";
    explore.textContent = "Explore rooms";

    body.append(title, address, summary, explore);
    card.append(photo, body);
    return card;
  });
  container.replaceChildren(...cards);
}
