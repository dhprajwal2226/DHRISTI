import networkx as nx
from rapidfuzz import fuzz
from typing import List, Dict, Any

class MergedEntity:
    def __init__(self, primary_id: str, aliases: list[str], properties: dict):
        self.primary_id = primary_id
        self.aliases = aliases
        self.properties = properties

class NexusCandidate:
    def __init__(self, common_entity_id: str, cases: list[str], confidence: float, relationship_type: str):
        self.common_entity_id = common_entity_id
        self.cases = cases
        self.confidence = confidence
        self.relationship_type = relationship_type

class NexusGraphEngine:
    def build_graph(self, entities: list, evidence: list) -> nx.DiGraph:
        G = nx.DiGraph()
        for e in entities:
            G.add_node(e.id, type="ENTITY", label=e.label, entity_type=e.type, properties=e.properties)
        
        for ev in evidence:
            G.add_node(ev.id, type="EVIDENCE", case_id=ev.case_id, confidence=ev.confidence)
            # In a real scenario, evidence links specific cases to specific entities.
            # Here we simulate by assuming properties or extracted_info match entity labels.
            for e in entities:
                if e.label in ev.extracted_info:
                    G.add_edge(ev.id, e.id, relation="MENTIONS")
                    G.add_edge(ev.case_id, ev.id, relation="HAS_EVIDENCE") # Assuming case nodes exist implicitly or explicitly
        return G

    def find_common_entities(self, case_id_a: str, case_id_b: str, entities: list, evidence: list) -> list[str]:
        # Simple heuristic: find entities that are mentioned in evidence of both cases
        entities_a = {e.id for ev in evidence if ev.case_id == case_id_a for e in entities if e.label in ev.extracted_info}
        entities_b = {e.id for ev in evidence if ev.case_id == case_id_b for e in entities if e.label in ev.extracted_info}
        return list(entities_a.intersection(entities_b))

    def detect_nexus_candidates(self, all_entities: list, all_evidence: list, all_cases: list) -> list[NexusCandidate]:
        candidates = []
        case_to_entities = {}
        for c in all_cases:
            case_to_entities[c.id] = {e.id for ev in all_evidence if ev.case_id == c.id for e in all_entities if e.label in ev.extracted_info}
        
        for i in range(len(all_cases)):
            for j in range(i+1, len(all_cases)):
                c1 = all_cases[i]
                c2 = all_cases[j]
                common = case_to_entities[c1.id].intersection(case_to_entities[c2.id])
                for ent_id in common:
                    # simplistic confidence calculation
                    candidates.append(NexusCandidate(ent_id, [c1.id, c2.id], 0.85, "SHARED_ENTITY"))
        return candidates

    def compute_confidence(self, common_entities: list[str], evidence_records: list, fuzzy_matches: bool) -> float:
        base = 0.5
        base += 0.1 * len(common_entities)
        if fuzzy_matches:
            base -= 0.1
        return min(0.99, base)

    def get_neighbors(self, entity_id: str, depth: int = 3, graph: nx.DiGraph = None) -> list[dict]:
        if not graph or entity_id not in graph:
            return []
        nodes = nx.single_source_shortest_path_length(graph, entity_id, cutoff=depth)
        return [{"id": n, "distance": d, "data": graph.nodes[n]} for n, d in nodes.items()]

    def entity_resolution(self, entities: list) -> list[MergedEntity]:
        merged = []
        visited = set()
        for i, e1 in enumerate(entities):
            if i in visited: continue
            current_aliases = [e1.id]
            for j, e2 in enumerate(entities):
                if i == j or j in visited: continue
                if e1.type == e2.type and fuzz.jaro_winkler(e1.label, e2.label) > 0.85:
                    current_aliases.append(e2.id)
                    visited.add(j)
            visited.add(i)
            merged.append(MergedEntity(e1.id, current_aliases, e1.properties))
        return merged
