import '@testing-library/jest-dom/vitest'

// jsdom has no layout APIs
Element.prototype.scrollIntoView ??= function () {}
