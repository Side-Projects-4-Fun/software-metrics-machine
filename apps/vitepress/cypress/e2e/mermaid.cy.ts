/// <reference types="cypress" />

describe('Mermaid diagrams', () => {
  it('renders the what-is-smm flowchart as an SVG', () => {
    cy.visit('/software-metrics-machine/what-is-smm.html');

    cy.get('vite-error-overlay').should('not.exist');
    cy.get('.mermaid svg')
      .should('be.visible')
      .should(($svg) => {
        const bounds = $svg[0].getBoundingClientRect();
        expect(bounds.width).to.be.greaterThan(0);
        expect(bounds.height).to.be.greaterThan(0);
      });
    cy.get('.mermaid svg .node').should('have.length', 5);
    cy.get('.mermaid svg .flowchart-link').should('have.length', 4);
    cy.get('.mermaid svg').should('contain.text', 'Fetch Data');
    cy.get('.mermaid svg').should('contain.text', 'Process Data');
    cy.get('.mermaid svg').should('contain.text', 'Plot Data with Dashboard');
    cy.get('.mermaid svg').should('contain.text', 'See Data with CLI');
    cy.get('.mermaid svg').should('contain.text', 'See Data with REST');
  });
});
