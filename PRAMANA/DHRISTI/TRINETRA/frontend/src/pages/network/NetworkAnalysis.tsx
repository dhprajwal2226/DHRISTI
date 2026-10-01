import React, { useCallback, useMemo } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  MiniMap,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
  MarkerType
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Card, CardContent } from '../../components/ui/Card';
import { Filter, ZoomIn, Search } from 'lucide-react';
import { EntityNode } from './EntityNode';

// We define our node types outside the component to avoid re-renders
const nodeTypes = {
  entity: EntityNode,
};

const initialNodes: Node[] = [
  { id: 'case-101', type: 'entity', position: { x: 400, y: 100 }, data: { label: 'CASE-101', type: 'Case', isExpanded: true } },
  { id: 'person-a', type: 'entity', position: { x: 200, y: 250 }, data: { label: 'Vikram Sharma', type: 'Person', isExpanded: false } },
  { id: 'phone-x', type: 'entity', position: { x: 400, y: 250 }, data: { label: '+91 98765 43210', type: 'Phone', isExpanded: false } },
  { id: 'org-y', type: 'entity', position: { x: 600, y: 250 }, data: { label: 'Global Tech Shell Corp', type: 'Organization', isExpanded: false, hasChildren: false } },
  { id: 'case-205', type: 'entity', position: { x: 400, y: 400 }, data: { label: 'CASE-205', type: 'Case', isExpanded: false, hasChildren: false } },
];

const initialEdges: Edge[] = [
  { id: 'e1', source: 'case-101', target: 'person-a', label: 'Primary Suspect', animated: true, style: { stroke: '#3b82f6' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#3b82f6' } },
  { id: 'e2', source: 'case-101', target: 'phone-x', label: 'Evidence', style: { stroke: '#475569' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#475569' } },
  { id: 'e3', source: 'person-a', target: 'org-y', label: 'Director Of', style: { stroke: '#10b981' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' } },
  { id: 'e4', source: 'person-a', target: 'phone-x', label: 'Owns', style: { stroke: '#f59e0b' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#f59e0b' } },
  { id: 'e5', source: 'phone-x', target: 'case-205', label: 'Nexus Link', animated: true, style: { stroke: '#ef4444', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#ef4444' } },
];

// Mock data for expansion
const generateMockChildren = (parentId: string, parentPos: { x: number, y: number }): { nodes: Node[], edges: Edge[] } => {
  const childNodes: Node[] = [];
  const childEdges: Edge[] = [];
  
  if (parentId === 'person-a') {
    childNodes.push({
      id: 'vehicle-1', type: 'entity', position: { x: parentPos.x - 150, y: parentPos.y + 150 },
      data: { label: 'KA 01 AB 1234', type: 'Vehicle', isExpanded: false, hasChildren: false }
    });
    childNodes.push({
      id: 'loc-1', type: 'entity', position: { x: parentPos.x, y: parentPos.y + 150 },
      data: { label: 'Safehouse Alpha', type: 'Location', isExpanded: false, hasChildren: false }
    });
    
    childEdges.push({ id: `e-${parentId}-vehicle-1`, source: parentId, target: 'vehicle-1', label: 'Registered', style: { stroke: '#a855f7' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#a855f7' } });
    childEdges.push({ id: `e-${parentId}-loc-1`, source: parentId, target: 'loc-1', label: 'Seen At', style: { stroke: '#10b981' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' } });
  } else if (parentId === 'phone-x') {
    childNodes.push({
      id: 'person-b', type: 'entity', position: { x: parentPos.x + 150, y: parentPos.y + 150 },
      data: { label: 'Unknown Caller', type: 'Person', isExpanded: false, hasChildren: false }
    });
    
    childEdges.push({ id: `e-${parentId}-person-b`, source: parentId, target: 'person-b', label: 'Calls', animated: true, style: { stroke: '#f59e0b' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#f59e0b' } });
  }

  return { nodes: childNodes, edges: childEdges };
};

export function NetworkAnalysis() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const handleExpandToggle = useCallback((nodeId: string) => {
    setNodes((nds) => {
      const targetNode = nds.find(n => n.id === nodeId);
      if (!targetNode) return nds;

      const isCurrentlyExpanded = targetNode.data.isExpanded;
      
      // Update the target node's state
      let updatedNodes = nds.map((n) => {
        if (n.id === nodeId) {
          return {
            ...n,
            data: { ...n.data, isExpanded: !isCurrentlyExpanded }
          };
        }
        return n;
      });

      if (isCurrentlyExpanded) {
        // Collapse: Remove child nodes and their edges
        // Simple approach: find nodes that are ONLY connected from this node.
        // For a robust implementation, we would track parent-child relationships directly.
        // Here we just remove nodes created by `generateMockChildren` for this ID.
        const mockChildren = generateMockChildren(nodeId, { x: 0, y: 0 });
        const childIdsToRemove = mockChildren.nodes.map(n => n.id);
        
        updatedNodes = updatedNodes.filter(n => !childIdsToRemove.includes(n.id));
        setEdges(eds => eds.filter(e => e.source !== nodeId || !childIdsToRemove.includes(e.target)));
      } else {
        // Expand: Add child nodes and edges
        const { nodes: newNodes, edges: newEdges } = generateMockChildren(nodeId, targetNode.position);
        
        // Add new nodes, avoiding duplicates
        const existingNodeIds = new Set(updatedNodes.map(n => n.id));
        const nodesToAdd = newNodes.filter(n => !existingNodeIds.has(n.id));
        
        updatedNodes = [...updatedNodes, ...nodesToAdd];
        
        setEdges(eds => {
          const existingEdgeIds = new Set(eds.map(e => e.id));
          const edgesToAdd = newEdges.filter(e => !existingEdgeIds.has(e.id));
          return [...eds, ...edgesToAdd];
        });
      }

      return updatedNodes;
    });
  }, [setNodes, setEdges]);

  // Inject the handleExpandToggle into node data
  const nodesWithActions = useMemo(() => {
    return nodes.map(node => ({
      ...node,
      data: {
        ...node.data,
        onExpandToggle: () => handleExpandToggle(node.id)
      }
    }));
  }, [nodes, handleExpandToggle]);

  return (
    <div className="flex flex-col h-full space-y-4 animate-in fade-in duration-500">
      <div className="flex justify-between items-end flex-shrink-0">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Network Topology Analysis</h2>
          <p className="text-slate-400 mt-1">Interactive investigation graph for discovering connections and hidden intelligence.</p>
        </div>
      </div>

      <div className="flex-1 flex gap-4 min-h-0">
        {/* FILTERS PANEL */}
        <Card className="w-64 flex-shrink-0 flex flex-col bg-surface/80">
          <div className="p-4 border-b border-border font-medium flex items-center gap-2 text-slate-200">
            <Filter className="h-4 w-4" /> Filters
          </div>
          <div className="p-4 flex-1 overflow-y-auto space-y-6">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Entity Types</label>
              <div className="space-y-2">
                {['Person', 'Phone', 'Vehicle', 'Location', 'Organization'].map(type => (
                  <label key={type} className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" defaultChecked className="rounded border-slate-700 bg-slate-900 text-primary focus:ring-primary/50" />
                    {type}
                  </label>
                ))}
              </div>
            </div>
            
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Confidence Level</label>
              <input type="range" min="0" max="100" defaultValue="50" className="w-full accent-intelligence-500" />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>0%</span>
                <span>100%</span>
              </div>
            </div>
          </div>
        </Card>

        {/* GRAPH AREA */}
        <Card className="flex-1 relative overflow-hidden bg-slate-950 border-slate-800">
          <div className="absolute top-4 left-4 z-10 w-72">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Find node in graph..." 
                className="w-full bg-slate-900/80 backdrop-blur border border-slate-700 rounded-md pl-9 pr-4 py-2 text-sm text-slate-200 focus:outline-none focus:border-intelligence-500 shadow-lg"
              />
            </div>
          </div>
          
          <ReactFlow
            nodes={nodesWithActions}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            fitView
            className="bg-slate-950"
          >
            <Background color="#334155" gap={16} />
            <Controls className="bg-slate-900 border-slate-700 fill-slate-300" />
            <MiniMap 
              nodeColor="#1e293b" 
              maskColor="rgba(2, 6, 23, 0.7)"
              className="bg-slate-900 border-slate-800"
            />
          </ReactFlow>
        </Card>
      </div>
    </div>
  );
}
