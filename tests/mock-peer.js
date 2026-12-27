// Test transport only. Playwright routes JSON between browser contexts.
class Events {
  on(name, fn) {
    this[name + "Handler"] = fn;
  }
  emit(name, arg) {
    this[name + "Handler"]?.(arg);
  }
}
export default class MockPeer extends Events {
  constructor(id) {
    super();
    this.id = id || crypto.randomUUID();
    window.deliver = (m) => {
      if (m.type === "connect") {
        this.channel = this.make(m.src, m.metadata);
        this.emit("connection", this.channel);
        window.relay({ type: "open" }).then(() => {
          this.channel.open = true;
          this.channel.emit("open");
        });
      } else if (this.channel) {
        if (m.type === "open") this.channel.open = true;
        this.channel.emit(m.type, m.data);
      }
    };
    setTimeout(() => this.emit("open"), 10);
  }
  make(peer, metadata) {
    const channel = new Events();
    return Object.assign(channel, {
      metadata,
      peer,
      send: (data) => window.relay({ type: "data", data }),
      close: () => {
        window.relay({ type: "close" });
        channel.emit("close");
      },
    });
  }
  connect(peer, { metadata }) {
    this.channel = this.make(peer, metadata);
    setTimeout(
      () => window.relay({ type: "connect", src: this.id, metadata }),
      20,
    );
    return this.channel;
  }
  destroy() {
    this.channel?.close();
  }
}
