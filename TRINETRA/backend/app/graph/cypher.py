import networkx as nx

class GraphQueryHelper:
    def match_pattern(self, graph: nx.DiGraph, pattern: str) -> list[dict]:
        # Simplified simulation of a cypher-like match.
        # e.g. pattern = "(a)-[r]->(b)"
        # We just return all edges.
        matches = []
        for u, v, data in graph.edges(data=True):
            matches.append({"source": u, "target": v, "relation": data})
        return matches

    def shortest_path(self, graph: nx.DiGraph, source: str, target: str) -> list:
        try:
            return nx.shortest_path(graph, source, target)
        except nx.NetworkXNoPath:
            return []
        except nx.NodeNotFound:
            return []

    def betweenness_centrality(self, graph: nx.DiGraph) -> dict:
        return nx.betweenness_centrality(graph)
